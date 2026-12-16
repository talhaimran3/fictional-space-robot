import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MessageSquare } from "lucide-react";
import {
  formatAllocatedHours,
  getEmployeeAllocatedHours,
  getShiftDurationHours,
} from "./shiftHours";

const startOfWeek = (date) => {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
};

const dayKey = (value) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const formatTime = (value) =>
  new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));

const statusClass = (status = "scheduled") =>
  String(status).toLowerCase().replace(/[^a-z0-9-]/g, "-");

let activeDragDate = null;
let suppressRotaCellClickUntil = 0;

const clearDropHighlights = () => {
  document
    .querySelectorAll(".pln-shifts__week-cell.is-drop-target")
    .forEach((cell) => cell.classList.remove("is-drop-target"));
};

function ShiftEventContent({ shift, hasNotes }) {
  return (
    <>
      <div className="pln-shifts__event-time-row">
        <strong>{formatTime(shift.start_time)}–{formatTime(shift.end_time)}</strong>
        {hasNotes && (
          <span className="pln-shifts__event-note" title="This shift has a note" aria-label="This shift has a note">
            <MessageSquare size={12} aria-hidden="true" />
          </span>
        )}
      </div>
      <span>{shift.name || "Scheduled Shift"}</span>
    </>
  );
}

function ShiftEvent({ shift, canManage, onSelectShift, onMoveShift }) {
  const holdTimer = useRef(null);
  const longPressActive = useRef(false);
  const touchStart = useRef(null);
  const touchPosition = useRef(null);
  const touchCard = useRef(null);
  const touchMoveHandler = useRef(null);
  const suppressClickUntil = useRef(0);
  const [touchDragPreview, setTouchDragPreview] = useState(null);
  const label = formatTime(shift.start_time) + "–" + formatTime(shift.end_time) + " " + (shift.name || "Scheduled Shift");
  const employee = shift.employee_name || "Unassigned";
  const supportsNativeDrag =
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function" ||
    !window.matchMedia("(pointer: coarse)").matches;
  const hasNotes = Boolean(String(shift.notes || "").trim());
  const eventClass =
    "pln-shifts__event pln-shifts__event--" +
    statusClass(shift.status) +
    (canManage ? " pln-shifts__event--movable" : "");

  useEffect(() => () => {
    window.clearTimeout(holdTimer.current);
    if (touchCard.current && touchMoveHandler.current) {
      touchCard.current.removeEventListener("touchmove", touchMoveHandler.current);
    }
  }, []);

  const finishTouchDrag = () => {
    window.clearTimeout(holdTimer.current);

    if (touchCard.current && touchMoveHandler.current) {
      touchCard.current.removeEventListener("touchmove", touchMoveHandler.current);
    }

    touchMoveHandler.current = null;
    touchCard.current?.classList.remove("is-touch-dragging-source");
    touchCard.current = null;
    touchStart.current = null;
    touchPosition.current = null;
    longPressActive.current = false;
    setTouchDragPreview(null);
    clearDropHighlights();
  };

  return (
    <>
      <button
        type="button"
        className={eventClass}
        title={employee + " · " + label + " · " + shift.status}
        disabled={!canManage}
        draggable={canManage && supportsNativeDrag}
        onClick={(event) => {
          if (
            Date.now() < suppressRotaCellClickUntil ||
            Date.now() < suppressClickUntil.current
          ) {
            suppressRotaCellClickUntil = 0;
            suppressClickUntil.current = 0;
            return;
          }
          onSelectShift?.(shift, event.currentTarget);
        }}
        onDragStart={(event) => {
          activeDragDate = dayKey(shift.start_time);
          event.currentTarget.classList.add("is-dragging");
          event.dataTransfer.setData("text/plain", String(shift.id));
          event.dataTransfer.setData("application/x-shift-date", activeDragDate);
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={(event) => {
          activeDragDate = null;
          suppressClickUntil.current = Date.now() + 500;
          suppressRotaCellClickUntil = Date.now() + 500;
          event.currentTarget.classList.remove("is-dragging");
          clearDropHighlights();
        }}
        onTouchStart={(event) => {
          if (!canManage || event.touches.length !== 1) return;

          const touch = event.touches[0];
          const card = event.currentTarget;
          const bounds = card.getBoundingClientRect();

          touchStart.current = {
            x: touch.clientX,
            y: touch.clientY,
            offsetX: touch.clientX - bounds.left,
            offsetY: touch.clientY - bounds.top,
            width: bounds.width,
            height: bounds.height,
          };
          touchPosition.current = { x: touch.clientX, y: touch.clientY };
          touchCard.current = card;
          longPressActive.current = false;
          window.clearTimeout(holdTimer.current);

          const handleTouchMove = (moveEvent) => {
            if (moveEvent.touches.length !== 1) {
              finishTouchDrag();
              return;
            }

            const currentTouch = moveEvent.touches[0];
            const startPosition = touchStart.current;
            if (!startPosition || !currentTouch) return;

            touchPosition.current = {
              x: currentTouch.clientX,
              y: currentTouch.clientY,
            };

            if (!longPressActive.current) {
              const movedX = Math.abs(currentTouch.clientX - startPosition.x);
              const movedY = Math.abs(currentTouch.clientY - startPosition.y);

              if (movedX > 12 || movedY > 12) {
                window.clearTimeout(holdTimer.current);
              }
              return;
            }

            if (moveEvent.cancelable) moveEvent.preventDefault();

            setTouchDragPreview({
              left: currentTouch.clientX - startPosition.offsetX,
              top: currentTouch.clientY - startPosition.offsetY,
              width: startPosition.width,
              height: startPosition.height,
            });

            const target = document.elementFromPoint(
              currentTouch.clientX,
              currentTouch.clientY
            );
            const cell = target?.closest("[data-employee-id][data-date-key]");
            clearDropHighlights();

            if (
              cell &&
              cell.dataset.dateKey === dayKey(shift.start_time) &&
              String(cell.dataset.employeeId || "") !== String(shift.employee_id || "")
            ) {
              cell.classList.add("is-drop-target");
            }
          };

          touchMoveHandler.current = handleTouchMove;
          card.addEventListener("touchmove", handleTouchMove, { passive: false });

          holdTimer.current = window.setTimeout(() => {
            if (!touchStart.current || !touchPosition.current) return;

            longPressActive.current = true;
            card.classList.add("is-touch-dragging-source");

            const position = touchPosition.current;
            setTouchDragPreview({
              left: position.x - touchStart.current.offsetX,
              top: position.y - touchStart.current.offsetY,
              width: touchStart.current.width,
              height: touchStart.current.height,
            });
          }, 450);
        }}
        onTouchEnd={(event) => {
          if (!longPressActive.current) {
            finishTouchDrag();
            return;
          }

          suppressClickUntil.current = Date.now() + 700;
          suppressRotaCellClickUntil = Date.now() + 700;

          const touch = event.changedTouches[0];
          const target = touch
            ? document.elementFromPoint(touch.clientX, touch.clientY)
            : null;
          const cell = target?.closest("[data-employee-id][data-date-key]");
          const canDrop =
            cell && cell.dataset.dateKey === dayKey(shift.start_time);
          const targetEmployeeId = canDrop ? cell.dataset.employeeId : null;
          const targetDateKey = canDrop ? cell.dataset.dateKey : null;

          finishTouchDrag();

          if (canDrop) {
            onMoveShift?.(shift, targetEmployeeId, targetDateKey);
          }
        }}
        onTouchCancel={finishTouchDrag}
      >
        <ShiftEventContent shift={shift} hasNotes={hasNotes} />
      </button>

      {touchDragPreview && createPortal(
        <div
          className={eventClass + " pln-shifts__event--touch-preview"}
          aria-hidden="true"
          style={{
            left: touchDragPreview.left,
            top: touchDragPreview.top,
            width: touchDragPreview.width,
            height: touchDragPreview.height,
          }}
        >
          <ShiftEventContent shift={shift} hasNotes={hasNotes} />
        </div>,
        document.body
      )}
    </>
  );
}

export default function ShiftCalendar({
  view,
  currentDate,
  shifts = [],
  employees = [],
  canManage = false,
  loading = false,
  onSelectShift,
  onAddShift,
  onMoveShift,
}) {
  const visibleShifts = [...shifts].sort(
    (a, b) => new Date(a.start_time) - new Date(b.start_time)
  );

  if (loading) {
    return <div className="pln-shifts__message">Loading this organization’s shifts…</div>;
  }

  // Week view shows seven dates; month view extends the same staff-by-date
  // rota across every date in the selected calendar month.
  let dates;
  if (view === "month") {
    const daysInMonth = new Date(
      currentDate.getFullYear(),
      currentDate.getMonth() + 1,
      0
    ).getDate();
    dates = Array.from({ length: daysInMonth }, (_, index) =>
      new Date(currentDate.getFullYear(), currentDate.getMonth(), index + 1)
    );
  } else {
    const firstDay = startOfWeek(currentDate);
    dates = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(firstDay);
      date.setDate(firstDay.getDate() + index);
      return date;
    });
  }

  const firstDateKey = dayKey(dates[0]);
  const lastDate = new Date(dates[dates.length - 1]);
  lastDate.setDate(lastDate.getDate() + 1);
  const endDateKey = dayKey(lastDate);
  const periodShifts = visibleShifts.filter((shift) => {
    const key = dayKey(shift.start_time);
    return key >= firstDateKey && key < endDateKey;
  });
  const employeeHours = getEmployeeAllocatedHours(periodShifts);
  const dailyHours = {};
  periodShifts.forEach((shift) => {
    const key = dayKey(shift.start_time);
    dailyHours[key] = (dailyHours[key] || 0) + getShiftDurationHours(shift);
  });
  const unassignedHours = periodShifts
    .filter((shift) => !shift.employee_id)
    .reduce((total, shift) => total + getShiftDurationHours(shift), 0);

  const rows = [...employees];
  const knownIds = new Set(rows.map((employee) => String(employee.id)));

  periodShifts.forEach((shift) => {
    if (shift.employee_id && !knownIds.has(String(shift.employee_id))) {
      rows.push({
        id: shift.employee_id,
        full_name: shift.employee_name || "Staff member",
        role: shift.employee_role || "",
      });
      knownIds.add(String(shift.employee_id));
    }
  });

  if (canManage || periodShifts.some((shift) => !shift.employee_id)) {
    rows.push({ id: "__unassigned__", full_name: "Unassigned shifts", role: "" });
  }

  const isMonth = view === "month";
  const columns = `minmax(190px, 225px) repeat(${dates.length}, minmax(${isMonth ? "112px" : "145px"}, 1fr))`;

  return (
    <div
      className={`pln-shifts__week-wrap ${isMonth ? "pln-shifts__week-wrap--month" : ""}`}
      aria-label={isMonth ? "Monthly staff rota" : "Weekly staff rota"}
    >
      {periodShifts.length === 0 && rows.length === 0 ? (
        <div className="pln-shifts__message">
          No staff or shifts are available for this organization yet.
        </div>
      ) : (
        <div
          className={`pln-shifts__week-grid ${isMonth ? "pln-shifts__week-grid--month" : ""}`}
          style={{ gridTemplateColumns: columns }}
        >
          <div className="pln-shifts__week-staff-head">Staff member <small>Allocated in this {isMonth ? "month" : "week"}</small></div>
          {dates.map((date) => (
            <div className="pln-shifts__week-day-head" key={dayKey(date)}>
              <span>{new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date)}</span>
              <strong>{date.getDate()}</strong>
              <small className="pln-shifts__day-hours">
                {formatAllocatedHours(dailyHours[dayKey(date)] || 0)} 
              </small>
            </div>
          ))}

          {rows.map((employee) => (
            <React.Fragment key={employee.id}>
              <div className="pln-shifts__week-employee">
                <strong>
                  {employee.id === "__unassigned__"
                    ? "Unassigned"
                    : employee.full_name || employee.name || employee.email}
                </strong>
                <span>
                  {employee.role ||
                    (employee.id === "__unassigned__" ? "Needs an assignee" : "Team member")}
                </span>
                <small className="pln-shifts__employee-hours">
                  {formatAllocatedHours(
                    employee.id === "__unassigned__"
                      ? unassignedHours
                      : employeeHours[String(employee.id)] || 0
                  )} 
                </small>
              </div>

              {dates.map((date) => {
                const dateKey = dayKey(date);
                const cellShifts = periodShifts.filter((shift) =>
                  dayKey(shift.start_time) === dateKey &&
                  (employee.id === "__unassigned__"
                    ? !shift.employee_id
                    : String(shift.employee_id) === String(employee.id))
                );

                return (
                  <div
                    className={`pln-shifts__week-cell ${canManage ? "is-addable" : ""}`}
                    key={`${employee.id}-${dateKey}`}
                    data-employee-id={employee.id === "__unassigned__" ? "" : employee.id}
                    data-date-key={dateKey}
                    aria-label={canManage ? `Add shift for ${employee.full_name || employee.name || "Unassigned"} on ${dateKey}` : undefined}
                    onClick={(event) => {
                      if (
                        !canManage ||
                        event.target.closest?.(".pln-shifts__event")
                      ) {
                        return;
                      }
                      if (Date.now() < suppressRotaCellClickUntil) {
                        suppressRotaCellClickUntil = 0;
                        return;
                      }
                      onAddShift?.({
                        date,
                        employeeId: employee.id === "__unassigned__" ? "" : employee.id,
                        anchorElement: event.currentTarget,
                      });
                    }}
                    onDragOver={(event) => {
                      if (!canManage) return;
                      if (activeDragDate && activeDragDate !== dateKey) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                      event.currentTarget.classList.add("is-drop-target");
                    }}
                    onDragLeave={(event) => {
                      if (event.currentTarget.contains(event.relatedTarget)) return;
                      event.currentTarget.classList.remove("is-drop-target");
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      event.currentTarget.classList.remove("is-drop-target");
                      activeDragDate = null;
                      suppressRotaCellClickUntil = Date.now() + 500;

                      const sourceDate = event.dataTransfer.getData("application/x-shift-date");
                      if (sourceDate && sourceDate !== dateKey) return;

                      const id = event.dataTransfer.getData("text/plain");
                      const draggedShift = periodShifts.find(
                        (item) => String(item.id) === id
                      );
                      if (draggedShift && dayKey(draggedShift.start_time) === dateKey) {
                        onMoveShift?.(
                          draggedShift,
                          employee.id === "__unassigned__" ? "" : employee.id,
                          dateKey
                        );
                      }
                    }}
                  >
                    {cellShifts.map((shift) => (
                      <ShiftEvent
                        key={shift.id}
                        shift={shift}
                        canManage={canManage}
                        onSelectShift={onSelectShift}
                        onMoveShift={onMoveShift}
                      />
                    ))}
                    {cellShifts.length === 0 && (
                      <span className="pln-shifts__empty-slot" aria-hidden="true">
                        {canManage ? "" : "—"}
                      </span>
                    )}
                  </div>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
