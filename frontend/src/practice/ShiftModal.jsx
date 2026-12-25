import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Trash2, Clock3, Hourglass, BriefcaseBusiness, UserRound } from "lucide-react";
import { formatAllocatedHours, getShiftDurationHours } from "./shiftHours";

const toDateTimeLocal = (value) => {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};

const emptyForm = (initial = {}) => ({
  name: initial.name || "Scheduled Shift",
  employee_id: initial.employee_id || "",
  start_time: toDateTimeLocal(initial.start_time),
  end_time: toDateTimeLocal(initial.end_time),
  status: initial.status || "scheduled",
  notes: initial.notes || "",
});

const formatTime = (value) => value
  ? new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value))
  : "—";

export default function ShiftModal({
  organizationName,
  employees = [],
  employeeHours = {},
  allocationPeriodLabel = "this week",
  shift = null,
  initialValues = {},
  anchorElement = null,
  saving = false,
  onClose,
  onSave,
  onDelete,
  readOnly = false,
}) {
  const [form, setForm] = useState(() => emptyForm(shift || initialValues));
  const [error, setError] = useState("");
  const [position, setPosition] = useState({ top: 20, left: 20, above: false, arrowLeft: 32 });
  const popoverRef = useRef(null);

  useEffect(() => {
    setForm(emptyForm(shift || initialValues));
    setError("");
  }, [shift, initialValues]);

  useLayoutEffect(() => {
    const updatePosition = () => {
      const anchor = anchorElement?.getBoundingClientRect();
      const popover = popoverRef.current;
      if (!anchor || !popover) return;

      const width = popover.offsetWidth;
      const height = popover.offsetHeight;
      const gap = 8;
      const margin = 12;
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
      const anchorCenter = anchor.left + anchor.width / 2;
      const left = Math.max(
        margin,
        Math.min(anchorCenter - width / 2, viewportWidth - width - margin)
      );
      const spaceBelow = viewportHeight - anchor.bottom;
      const above = spaceBelow < height + gap && anchor.top >= height + gap;

      let top = above
        ? anchor.top - height - gap
        : anchor.bottom + gap;
      top = Math.max(margin, Math.min(top, viewportHeight - height - margin));

      const arrowLeft = Math.max(
        18,
        Math.min(anchorCenter - left, width - 18)
      );

      setPosition({ top, left, above, arrowLeft });
    };

    updatePosition();
    const frame = requestAnimationFrame(updatePosition);
    const popover = popoverRef.current;
    const resizeObserver = typeof ResizeObserver !== "undefined" && popover
      ? new ResizeObserver(updatePosition)
      : null;

    if (resizeObserver && popover) resizeObserver.observe(popover);

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    const handleDocumentClick = (event) => {
      if (popoverRef.current?.contains(event.target)) return;

      // Close the current popover but let the clicked calendar cell or
      // toolbar control continue handling the same click.
      onClose?.();
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };

    document.addEventListener("click", handleDocumentClick, true);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("click", handleDocumentClick, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [anchorElement, onClose]);

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!form.start_time || !form.end_time) {
      setError("Choose both a start and end time.");
      return;
    }
    if (new Date(form.start_time) >= new Date(form.end_time)) {
      setError("The end time must be later than the start time.");
      return;
    }

    try {
      await onSave({
        name: form.name.trim() || "Scheduled Shift",
        employee_id: form.employee_id || null,
        start_time: new Date(form.start_time).toISOString(),
        end_time: new Date(form.end_time).toISOString(),
        status: form.status,
        notes: form.notes.trim() || null,
      });
    } catch (saveError) {
      setError(saveError?.message || "Could not save this shift.");
    }
  };

  const deleteShift = async () => {
    setError("");
    try {
      await onDelete?.();
    } catch (deleteError) {
      setError(deleteError?.message || "Could not delete this shift.");
    }
  };

  const duration = shift ? getShiftDurationHours(shift) : 0;
  const employee = employees.find((item) => String(item.id) === String(shift?.employee_id));
  const role = employee?.role || shift?.employee_role || "Not assigned";

  return createPortal(
    (
    <section
      ref={popoverRef}
      className={`pln-shifts__popover ${position.above ? "is-above" : ""}`}
      style={{
        top: position.top,
        left: position.left,
        "--popover-arrow-left": `${position.arrowLeft}px`,
      }}
      role="dialog"
      aria-modal="false"
      aria-labelledby="pln-shift-modal-title"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <span className="pln-shifts__popover-arrow" aria-hidden="true" />
      <header className="pln-shifts__modal-header">
        <div>
          <span>{organizationName || "Organization"}</span>
          <h2 id="pln-shift-modal-title">{readOnly ? "Shift details" : shift ? "Edit shift" : "Create shift"}</h2>
        </div>
        <button type="button" className="pln-shifts__icon-button" onClick={onClose} aria-label="Close dialog">
          <X size={18} />
        </button>
      </header>

      {shift && !readOnly && (
        <div className="pln-shifts__popover-details">
          <div><Clock3 size={15} /><span><small>Time</small><strong>{formatTime(shift.start_time)} – {formatTime(shift.end_time)}</strong></span></div>
          <div><Hourglass size={15} /><span><small>Total hours</small><strong>{formatAllocatedHours(duration)}</strong></span></div>
          <div><BriefcaseBusiness size={15} /><span><small>Role / department</small><strong>{role}</strong></span></div>
          <div><UserRound size={15} /><span><small>Assigned to</small><strong>{employee?.full_name || employee?.name || shift.employee_name || "Unassigned"}</strong></span></div>
        </div>
      )}

      {readOnly ? (
        <div className="pln-shifts__popover-details pln-shifts__popover-readonly">
          <div><Clock3 size={15} /><span><small>Time</small><strong>{formatTime(shift.start_time)} – {formatTime(shift.end_time)}</strong></span></div>
          <div><Hourglass size={15} /><span><small>Total hours</small><strong>{formatAllocatedHours(duration)}</strong></span></div>
          <div><BriefcaseBusiness size={15} /><span><small>Role / department</small><strong>{role}</strong></span></div>
          <div><UserRound size={15} /><span><small>Assigned to</small><strong>{employee?.full_name || employee?.name || shift.employee_name || "Unassigned"}</strong></span></div>
          <div><span><small>Status</small><strong>{String(shift.status || "scheduled").replace(/_/g, " ")}</strong></span></div>
          {String(shift.notes || "").trim() && (
            <div className="pln-shifts__readonly-notes">
              <span><small>Notes</small><strong>{shift.notes}</strong></span>
            </div>
          )}
        </div>
      ) : (
        <form className="pln-shifts__modal-form" onSubmit={submit}>
          <label>
            Shift name
            <input name="name" value={form.name} onChange={update} maxLength={255} required disabled={saving} />
          </label>
  
          <label>
            Staff member
            <select name="employee_id" value={form.employee_id} onChange={update} disabled={saving}>
              <option value="">Unassigned</option>
              {employees.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name || item.name || item.email} — {formatAllocatedHours(employeeHours[String(item.id)] || 0)} allocated
                </option>
              ))}
            </select>
            <small className="pln-shifts__allocation-hint">Hours already assigned in {allocationPeriodLabel}.</small>
          </label>
  
          <div className="pln-shifts__form-row">
            <label>Starts<input type="datetime-local" name="start_time" value={form.start_time} onChange={update} required disabled={saving} /></label>
            <label>Ends<input type="datetime-local" name="end_time" value={form.end_time} onChange={update} required disabled={saving} /></label>
          </div>
  
          <label>
            Status
            <select name="status" value={form.status} onChange={update} disabled={saving}>
              <option value="scheduled">Scheduled</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="no-show">No-show</option>
            </select>
          </label>
  
          <label>Notes<textarea name="notes" value={form.notes} onChange={update} rows={2} maxLength={5000} disabled={saving} /></label>
          {error && <p className="pln-shifts__form-error" role="alert">{error}</p>}
          <footer className="pln-shifts__modal-actions">
            {shift && <button type="button" className="pln-shifts__button pln-shifts__button--danger" disabled={saving} onClick={deleteShift}><Trash2 size={15} /> Delete</button>}
            <span className="pln-shifts__actions-spacer" />
            <button type="button" className="pln-shifts__button pln-shifts__button--quiet" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="pln-shifts__button pln-shifts__button--primary" disabled={saving}>{saving ? "Saving…" : shift ? "Save changes" : "Create shift"}</button>
          </footer>
        </form>
      )}
    </section>
    ),
    document.body
  );
}
