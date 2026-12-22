import { useState } from "react";
import { RefreshCw } from "lucide-react";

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

const formatTime = (value) => {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
};

const getActivityStatus = (shift, now) => {
  const attendance = shift.attendance || {};
  const attendanceStatus = String(attendance.status || "").toLowerCase();
  const shiftStatus = String(shift.status || "").toLowerCase();

  if (attendanceStatus === "absent" || ["no-show", "no_show"].includes(shiftStatus)) {
    return "Absent";
  }
  if (attendanceStatus === "rejected") return "Rejected";
  if (attendance.clock_out_at) return "Completed";
  if (attendance.clock_in_at) return "Working";
  if (new Date(shift.start_time) <= now) return "Not clocked in";
  return "Upcoming";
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
          <div>
            <i className="blue" />
            <strong>{punctualPct}%</strong>
            <span>Punctual ({summary.punctual || 0})</span>
          </div>
          <div>
            <i className="orange" />
            <strong>{latePct}%</strong>
            <span>Late ({summary.late || 0})</span>
          </div>
          <div>
            <i className="orange2" />
            <strong>{absentPct}%</strong>
            <span>Absent ({summary.absent || 0})</span>
          </div>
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
  const [activeTab, setActiveTab] = useState("activity");
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

  const todayRows = records
    .filter((shift) => {
      if (!shift.employee_id) return false;
      if (["cancelled", "no-show", "no_show"].includes(String(shift.status || "").toLowerCase())) {
        return !["cancelled"].includes(String(shift.status || "").toLowerCase());
      }

      const start = new Date(shift.start_time);
      const end = new Date(shift.end_time);
      return start < startOfTomorrow && end > startOfToday;
    })
    .map((shift) => ({
      ...shift,
      activityStatus: getActivityStatus(shift, now),
    }))
    .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

  const scheduledCount = todayRows.length;
  const clockedInCount = todayRows.filter(
    (shift) => shift.attendance?.clock_in_at && shift.activityStatus !== "Absent"
  ).length;
  const awaitingCount = todayRows.filter(
    (shift) => shift.activityStatus === "Not clocked in"
  ).length;
  const upcomingCount = todayRows.filter(
    (shift) => shift.activityStatus === "Upcoming"
  ).length;

  const todayLabel = now.toLocaleDateString([], {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <section className="pd-card pd-staff-overview">
      <div className="pd-staff-overview-heading">
        <div>
          <h2>{activeTab === "activity" ? "Staff Activity" : "Staff Attendance Overview"}</h2>
          <p>{activeTab === "activity" ? `Today · ${todayLabel}` : "All recorded shifts"}</p>
        </div>
        <button
          type="button"
          className="pd-staff-refresh"
          onClick={onRefresh}
          disabled={loading || !onRefresh}
          aria-label="Refresh staff overview"
          title="Refresh"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      <div className="pd-staff-tabs" role="tablist" aria-label="Staff overview">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "activity"}
          className={activeTab === "activity" ? "active" : ""}
          onClick={() => setActiveTab("activity")}
        >
          Staff Activity
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "attendance"}
          className={activeTab === "attendance" ? "active" : ""}
          onClick={() => setActiveTab("attendance")}
        >
          Staff Attendance
        </button>
      </div>

      {activeTab === "activity" ? (
        <div role="tabpanel" className="pd-staff-panel">
          <div className="pd-staff-stats">
            <div className="pd-staff-stat">
              <strong>{scheduledCount}</strong>
              <span>Scheduled</span>
            </div>
            <div className="pd-staff-stat is-success">
              <strong>{clockedInCount}</strong>
              <span>Clocked in</span>
            </div>
            <div className="pd-staff-stat is-warning">
              <strong>{awaitingCount}</strong>
              <span>Not clocked in</span>
            </div>
            <div className="pd-staff-stat">
              <strong>{upcomingCount}</strong>
              <span>Upcoming</span>
            </div>
          </div>

          {loading ? (
            <p role="status" className="pd-attendance-message">Loading today's staff…</p>
          ) : error ? (
            <p role="alert" className="pd-attendance-message">{error}</p>
          ) : todayRows.length === 0 ? (
            <p className="pd-staff-empty">No assigned staff shifts scheduled today.</p>
          ) : (
            <div className="pd-staff-list">
              <div className="pd-staff-row pd-staff-list-head">
                <span>Staff member</span>
                <span>Scheduled shift</span>
                <span>Clock-in</span>
                <span>Status</span>
              </div>
              {todayRows.map((shift) => (
                <div className="pd-staff-row" key={shift.id}>
                  <strong className="pd-staff-name">
                    {shift.employee_name || shift.employee_email || "Staff member"}
                  </strong>
                  <span className="pd-staff-shift">
                    {formatTime(shift.start_time)} – {formatTime(shift.end_time)}
                  </span>
                  <span className="pd-staff-clock">
                    {formatTime(shift.attendance?.clock_in_at)}
                  </span>
                  <span className={`pd-staff-status ${shift.activityStatus.toLowerCase().replace(/ /g, "-")}`}>
                    {shift.activityStatus}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div role="tabpanel" className="pd-staff-panel">
          <AttendanceContent summary={summary} loading={loading} error={error} />
        </div>
      )}
    </section>
  );
}
