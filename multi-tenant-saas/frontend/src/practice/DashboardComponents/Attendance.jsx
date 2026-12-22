import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useAuth } from "../../context/authContext";
import apiClient from "../../api/client";
import "./Attendance.css";

const COLORS = {
  punctual: "#63a8dc",
  late: "#e7a15e",
  absent: "#df8058",
};

const EMPTY_SUMMARY = {
  punctual: 0,
  late: 0,
  absent: 0,
  awaiting_clock_in: 0,
  evaluated: 0,
  percentages: { punctual: 0, late: 0, absent: 0 },
};

const dateKey = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const parseDateKey = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const formatTime = (value) => {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
};

const formatShiftTime = (shifts) => {
  if (!shifts.length) return "—";
  return shifts
    .map((shift) => `${formatTime(shift.start_time)} – ${formatTime(shift.end_time)}`)
    .join(", ");
};

function AttendanceContent({ summary = EMPTY_SUMMARY, loading, error }) {
  const total = Number(summary.evaluated || 0);
  const punctualPct = Number(summary.percentages?.punctual || 0);
  const latePct = Number(summary.percentages?.late || 0);
  const absentPct = Number(summary.percentages?.absent || 0);
  const punctualEnd = punctualPct * 3.6;
  const lateEnd = punctualEnd + latePct * 3.6;

  const donutStyle = {
    background:
      total === 0
        ? "#e9edf2"
        : `conic-gradient(${COLORS.punctual} 0deg ${punctualEnd}deg, ${COLORS.late} ${punctualEnd}deg ${lateEnd}deg, ${COLORS.absent} ${lateEnd}deg 360deg)`,
  };

  if (loading) {
    return <p role="status" className="pd-attendance-message">Loading attendance…</p>;
  }

  if (error) {
    return <p role="alert" className="pd-attendance-message">{error}</p>;
  }

  return (
    <>
      <div className="pd-donut-area">
        <div
          className="pd-donut"
          style={donutStyle}
          role="img"
          aria-label={`Punctual ${punctualPct} percent, late ${latePct} percent, absent ${absentPct} percent`}
        >
          <div className="pd-donut-hole" />
        </div>
        <div className="pd-donut-labels">
          <div><i className="blue" /><strong>{punctualPct}%</strong><span>Punctual ({summary.punctual || 0})</span></div>
          <div><i className="orange" /><strong>{latePct}%</strong><span>Late ({summary.late || 0})</span></div>
          <div><i className="orange2" /><strong>{absentPct}%</strong><span>Absent ({summary.absent || 0})</span></div>
        </div>
      </div>
      <p className="pd-attendance-footnote">
        {total === 0
          ? "No arrivals or absences have been recorded yet."
          : `Based on ${total} recorded arrival(s) or absence(s) across all shifts.`}
        {summary.awaiting_clock_in > 0
          ? ` ${summary.awaiting_clock_in} shift(s) have no clock-in recorded.`
          : ""}
      </p>
    </>
  );
}

export function StaffOverview({
  records = [],
  summary = EMPTY_SUMMARY,
  loading = false,
  error = "",
  onRefresh,
}) {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState("working");
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(true);
  const [employeesError, setEmployeesError] = useState("");
  const [employeeReload, setEmployeeReload] = useState(0);
  const [attendanceTab, setAttendanceTab] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => parseDateKey(dateKey(new Date())));
  const calendarRef = useRef(null);


  useEffect(() => {
    let active = true;

    async function loadEmployees() {
      try {
        setEmployeesLoading(true);
        setEmployeesError("");
        const response = await apiClient.get("/employees/all", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!active) return;
        setEmployees(Array.isArray(response.data?.employees) ? response.data.employees : []);
      } catch (requestError) {
        if (!active) return;
        setEmployees([]);
        setEmployeesError(
          requestError?.response?.data?.message ||
          requestError?.response?.data?.error ||
          requestError.message ||
          "Unable to load staff."
        );
      } finally {
        if (active) setEmployeesLoading(false);
      }
    }

    if (token) loadEmployees();
    else {
      setEmployees([]);
      setEmployeesLoading(false);
    }

    return () => { active = false; };
  }, [token, employeeReload]);

  useEffect(() => {
    if (!calendarOpen) return;
    const closeCalendar = (event) => {
      if (event.type === "keydown" && event.key === "Escape") {
        setCalendarOpen(false);
      } else if (event.type === "pointerdown" && !calendarRef.current?.contains(event.target)) {
        setCalendarOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeCalendar);
    document.addEventListener("keydown", closeCalendar);
    return () => {
      document.removeEventListener("pointerdown", closeCalendar);
      document.removeEventListener("keydown", closeCalendar);
    };
  }, [calendarOpen]);

  const selectedDay = parseDateKey(selectedDate);
  const nextDay = new Date(selectedDay);
  nextDay.setDate(nextDay.getDate() + 1);

  const dayShifts = useMemo(() => records.filter((shift) => {
    if (!shift.employee_id || String(shift.status || "").toLowerCase() === "cancelled") return false;
    const start = new Date(shift.start_time);
    const end = new Date(shift.end_time);
    return start < nextDay && end > selectedDay;
  }), [records, selectedDate]);

  const staffRows = useMemo(() => {
    const shiftsByEmployee = new Map();
    dayShifts.forEach((shift) => {
      const key = String(shift.employee_id);
      if (!shiftsByEmployee.has(key)) shiftsByEmployee.set(key, []);
      shiftsByEmployee.get(key).push(shift);
    });

    return employees
      .filter((employee) => employee.role !== "developer")
      .map((employee) => {
        const shifts = (shiftsByEmployee.get(String(employee.id)) || [])
          .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
        const now = new Date();
        const activeShift = shifts.find((shift) =>
          shift.attendance?.clock_in_at && !shift.attendance?.clock_out_at
        );
        const notClockedShift = shifts.find((shift) =>
          !shift.attendance?.clock_in_at && new Date(shift.start_time) <= now
        );
        const upcomingShift = shifts.find((shift) =>
          !shift.attendance?.clock_in_at && new Date(shift.start_time) > now
        );
        const completedShift = shifts.find((shift) =>
          shift.attendance?.clock_in_at && shift.attendance?.clock_out_at
        );
        const status = activeShift
          ? "Working"
          : notClockedShift
            ? "Not clocked in"
            : upcomingShift
              ? "Upcoming"
              : completedShift
                ? "Completed"
                : shifts.length === 0
                  ? "Off"
                  : "Not clocked in";
        const statusShift = activeShift || notClockedShift || upcomingShift || completedShift || shifts[0];

        return {
          id: employee.id,
          name: employee.full_name || employee.name || employee.email || "Staff member",
          shifts,
          status,
          clockIn: statusShift?.attendance?.clock_in_at || null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
  }, [employees, dayShifts]);

  const statusOrder = ["Working", "Not clocked in", "Upcoming", "Off", "Completed"];
  const statusRows = Object.fromEntries(
    statusOrder.map((status) => [status, staffRows.filter((person) => person.status === status)])
  );
  const activeStatus = { working: "Working", "not-clocked-in": "Not clocked in", upcoming: "Upcoming", off: "Off", completed: "Completed" }[activeTab];
  const visibleRows = statusRows[activeStatus] || statusRows.Working;

  const changeDate = (offset) => {
    const date = new Date(selectedDay);
    date.setDate(date.getDate() + offset);
    setSelectedDate(dateKey(date));
  };

  const isToday = selectedDate === dateKey(new Date());

  return (
    <section className="pd-card pd-staff-overview">
      <div className="pd-staff-overview-heading">
        <div>
          <h2>{attendanceTab ? "Staff Attendance Overview" : "Staff Activity"}</h2>
          <p>{attendanceTab ? "All recorded shifts" : "Select a date to view your team"}</p>
        </div>
        <button
          type="button"
          className="pd-staff-refresh"
          onClick={() => {
            onRefresh?.();
            setEmployeeReload((value) => value + 1);
          }}
          disabled={loading || employeesLoading}
          aria-label="Refresh staff overview"
          title="Refresh"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      <div className="pd-staff-tabs" role="tablist" aria-label="Staff overview">
        <button type="button" role="tab" aria-selected={!attendanceTab} className={!attendanceTab ? "active" : ""} onClick={() => setAttendanceTab(false)}>Staff Activity</button>
        <button type="button" role="tab" aria-selected={attendanceTab} className={attendanceTab ? "active" : ""} onClick={() => setAttendanceTab(true)}>Staff Attendance</button>
      </div>

      {attendanceTab ? (
        <div role="tabpanel" className="pd-staff-panel">
          <AttendanceContent summary={summary} loading={loading} error={error} />
        </div>
      ) : (
        <div role="tabpanel" className="pd-staff-panel">
          <div className="pd-activity-date-row">
            <button type="button" className="pd-activity-date-arrow" onClick={() => changeDate(-1)} aria-label="Previous day"><ChevronLeft size={18}/></button>
            <div className="pd-activity-date-current" aria-live="polite">
              <strong>{selectedDay.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</strong>
              {isToday ? (
                <span className="pd-activity-today">Today</span>
              ) : (
                <button type="button" className="pd-activity-today pd-activity-today-button" onClick={() => setSelectedDate(dateKey(new Date()))}>Today</button>
              )}
            </div>
            <button type="button" className="pd-activity-date-arrow" onClick={() => changeDate(1)} aria-label="Next day"><ChevronRight size={18}/></button>
            <div className="pd-activity-calendar-wrap" ref={calendarRef}>
              <button type="button" className="pd-activity-calendar" title="Pick a date" aria-expanded={calendarOpen} onClick={() => {
                setCalendarMonth(new Date(selectedDay.getFullYear(), selectedDay.getMonth(), 1));
                setCalendarOpen((open) => !open);
              }}>
                <CalendarDays size={16}/>
                <span>Pick a date</span>
              </button>
              {calendarOpen && (
                <div className="pd-activity-calendar-popover" role="dialog" aria-label="Choose a date">
                  <div className="pd-activity-calendar-heading">
                    <strong>{calendarMonth.toLocaleDateString([], { month: "long", year: "numeric" })}</strong>
                    <div>
                      <button type="button" aria-label="Previous month" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}><ChevronLeft size={16}/></button>
                      <button type="button" aria-label="Next month" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}><ChevronRight size={16}/></button>
                    </div>
                  </div>
                  <div className="pd-activity-calendar-grid">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span className="weekday" key={day}>{day}</span>)}
                    {Array.from({ length: 42 }, (_, index) => {
                      const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
                      const offset = (firstDay.getDay() + 6) % 7;
                      const day = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1 - offset + index);
                      const key = dateKey(day);
                      const outsideMonth = day.getMonth() !== calendarMonth.getMonth();
                      return <button type="button" key={key} className={`day ${key === selectedDate ? "selected" : ""} ${outsideMonth ? "outside" : ""}`} onClick={() => {
                        setSelectedDate(key);
                        setCalendarOpen(false);
                      }}>{day.getDate()}</button>;
                    })}
                  </div>
                  <div className="pd-activity-calendar-footer">
                    <button type="button" onClick={() => {
                      const today = new Date();
                      setSelectedDate(dateKey(today));
                      setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                      setCalendarOpen(false);
                    }}>Today</button>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="pd-activity-filter-tabs" role="tablist" aria-label="Filter staff by activity">
            {[
              ["Working", "working"],
              ["Not clocked in", "not-clocked-in"],
              ["Upcoming", "upcoming"],
              ["Off", "off"],
              ["Completed", "completed"],
            ].map(([label, status]) => (
              <button
                type="button"
                key={status}
                role="tab"
                aria-selected={activeTab === status}
                className={activeTab === status ? "active" : ""}
                onClick={() => setActiveTab(status)}
              >
                {label} <span>{statusRows[label].length}</span>
              </button>
            ))}
          </div>

          {loading || employeesLoading ? (
            <p role="status" className="pd-attendance-message">Loading staff activity…</p>
          ) : error || employeesError ? (
            <p role="alert" className="pd-attendance-message">{error || employeesError}</p>
          ) : visibleRows.length === 0 ? (
            <p className="pd-staff-empty">No staff in this view for the selected date.</p>
          ) : (
            <div className="pd-staff-list">
              <div className="pd-staff-row pd-staff-list-head">
                <span>Staff member</span>
                <span>Scheduled shift</span>
                <span>Clock-in</span>
                <span>Status</span>
              </div>
              {visibleRows.map((person) => (
                <div className="pd-staff-row" key={person.id}>
                  <strong className="pd-staff-name">{person.name}</strong>
                  <span className="pd-staff-shift">{formatShiftTime(person.shifts)}</span>
                  <span className="pd-staff-clock">{formatTime(person.clockIn)}</span>
                  <span className={`pd-staff-status ${person.status.toLowerCase().replace(/ /g, "-")}`}>{person.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
