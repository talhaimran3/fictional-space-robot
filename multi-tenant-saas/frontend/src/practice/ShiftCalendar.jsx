import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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

const getIsoWeekNumber = (date) => {
  const value = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1));
  return Math.ceil(((value - yearStart) / 86400000 + 1) / 7);
};

const statusClass = (status = "scheduled") =>
  String(status).toLowerCase().replace(/[^a-z0-9-]/g, "-");

let suppressRotaCellClickUntil = 0;

const clearDropHighlights = () => {
  document
    .querySelectorAll(".pln-shifts__week-cell.is-drop-target")
    .forEach((cell) => cell.classList.remove("is-drop-target"));
};

function ShiftEventContent({ shift, noteOpen, onToggleNote }) {
  const note = String(shift.notes || "").trim();

  const noteIcon = (placement) => note && (
    <span
      className={`pln-shifts__note-indicator pln-shifts__note-indicator--${placement}`}
      role="button"
      tabIndex={0}
      aria-label={noteOpen ? "Hide shift note" : "Read shift note"}
      aria-expanded={noteOpen}
      onClick={(event) => {
        event.stopPropagation();
        onToggleNote(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          event.stopPropagation();
          onToggleNote(event.currentTarget);
        }
      }}
      onTouchStart={(event) => event.stopPropagation()}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M5 2.75h7l3 3v11.5H5z" />
        <path d="M12 2.75v3h3M7.5 9h5M7.5 12h5" />
      </svg>
    </span>
  );

  return (
    <>
      <div className="pln-shifts__event-time-row">
        <strong>{formatTime(shift.start_time)}–{formatTime(shift.end_time)}</strong>
        {noteIcon("desktop")}
      </div>
      <div className="pln-shifts__event-name-row">
        <span>{shift.name || "Scheduled Shift"}</span>
        {noteIcon("mobile")}
      </div>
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
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteAnchor, setNoteAnchor] = useState(null);
  const [notePosition, setNotePosition] = useState({ top: 0, left: 0 });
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
    (canManage ? " pln-shifts__event--movable" : "") +
    (hasNotes ? " pln-shifts__event--has-notes" : "");

  useEffect(() => () => {
    window.clearTimeout(holdTimer.current);
    if (touchCard.current && touchMoveHandler.current) {
      touchCard.current.removeEventListener("touchmove", touchMoveHandler.current);
    }
  }, []);

  useEffect(() => {
    if (!noteOpen || !noteAnchor) return;

    const updatePosition = () => {
      const bounds = noteAnchor.getBoundingClientRect();
      const width = Math.min(240, window.innerWidth - 24);
      const left = Math.max(12, Math.min(bounds.left, window.innerWidth - width - 12));
      const below = bounds.bottom + 8;
      const top = below + 112 <= window.innerHeight
        ? below
        : Math.max(12, bounds.top - 112);
      setNotePosition({ top, left });
    };

    const closeOnOutsideClick = (event) => {
      if (!event.target.closest?.(".pln-shifts__note-popover") &&
          !event.target.closest?.(".pln-shifts__note-indicator")) {
        setNoteOpen(false);
        setNoteAnchor(null);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setNoteOpen(false);
        setNoteAnchor(null);
      }
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("click", closeOnOutsideClick, true);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("click", closeOnOutsideClick, true);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [noteOpen, noteAnchor, shift.notes]);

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
          event.currentTarget.classList.add("is-dragging");
          event.dataTransfer.setData("text/plain", String(shift.id));
          event.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={(event) => {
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
              (cell.dataset.dateKey !== dayKey(shift.start_time) ||
                String(cell.dataset.employeeId || "") !== String(shift.employee_id || ""))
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
          const canDrop = Boolean(cell);
          const targetEmployeeId = canDrop ? cell.dataset.employeeId : null;
          const targetDateKey = canDrop ? cell.dataset.dateKey : null;

          finishTouchDrag();

          if (canDrop) {
            onMoveShift?.(shift, targetEmployeeId, targetDateKey);
          }
        }}
        onTouchCancel={finishTouchDrag}
      >
        <ShiftEventContent
          shift={shift}
          noteOpen={noteOpen}
          onToggleNote={(anchor) => {
            if (noteOpen) {
              setNoteOpen(false);
              setNoteAnchor(null);
            } else {
              setNoteAnchor(anchor);
              setNoteOpen(true);
            }
          }}
        />
      </button>

      {noteOpen && noteAnchor && createPortal(
        <div
          className="pln-shifts__note-popover"
          role="status"
          style={{ top: notePosition.top, left: notePosition.left }}
          onClick={(event) => event.stopPropagation()}
        >
          <span className="pln-shifts__note-popover-title">Shift note</span>
          <p>{String(shift.notes || "").trim()}</p>
        </div>,
        document.body
      )}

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
          <ShiftEventContent shift={shift} />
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
  const isNarrowScreen = typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches;
  const isVeryNarrowScreen = typeof window !== "undefined" && window.matchMedia("(max-width: 380px)").matches;
  const columns = isNarrowScreen
    ? `minmax(${isVeryNarrowScreen ? "124px" : "140px"}, ${isVeryNarrowScreen ? "124px" : "140px"}) repeat(${dates.length}, ${isVeryNarrowScreen ? "78px" : "88px"})`
    : `minmax(164px, 190px) repeat(${dates.length}, minmax(${isMonth ? "112px" : "145px"}, 1fr))`;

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
          <div className="pln-shifts__week-staff-head">
            <strong>{isMonth ? "Month summary" : `Week ${getIsoWeekNumber(dates[0])} summary`}</strong>
            <small>{periodShifts.length} {periodShifts.length === 1 ? "shift" : "shifts"}</small>
          </div>
          {dates.map((date) => {
            const isToday = dayKey(date) === dayKey(new Date());
            return (
              <div
                className={`pln-shifts__week-day-head ${isToday ? "is-today" : ""}`}
                key={dayKey(date)}
              >
                <span>{new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date)}</span>
                <strong>{date.getDate()}</strong>
                <small className="pln-shifts__day-hours">
                  {formatAllocatedHours(dailyHours[dayKey(date)] || 0)}
                </small>
              </div>
            );
          })}

          {rows.map((employee) => (
            <React.Fragment key={employee.id}>
              <div className="pln-shifts__week-employee">
                <div className="pln-shifts__employee-identity">
                  <span className="pln-shifts__employee-avatar" aria-hidden="true">
                    {employee.id === "__unassigned__"
                      ? "—"
                      : String(employee.full_name || employee.name || employee.email || "S")
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part[0])
                          .join("")
                          .toUpperCase()}
                  </span>
                  <strong title={employee.full_name || employee.name || employee.email || "Unassigned"}>
                    {employee.id === "__unassigned__"
                      ? "Unassigned"
                      : employee.full_name || employee.name || employee.email}
                  </strong>
                </div>
                <small className="pln-shifts__employee-hours">
                  {formatAllocatedHours(
                    employee.id === "__unassigned__"
                      ? unassignedHours
                      : employeeHours[String(employee.id)] || 0
                  )}
                </small>
                <small className="pln-shifts__employee-shift-count">
                  {periodShifts.filter((shift) =>
                    employee.id === "__unassigned__"
                      ? !shift.employee_id
                      : String(shift.employee_id) === String(employee.id)
                  ).length} shifts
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
                      suppressRotaCellClickUntil = Date.now() + 500;

                      const id = event.dataTransfer.getData("text/plain");
                      const draggedShift = periodShifts.find(
                        (item) => String(item.id) === id
                      );
                      if (draggedShift) {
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
