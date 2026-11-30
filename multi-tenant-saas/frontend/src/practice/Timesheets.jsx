import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, RefreshCw, Save, X } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/authContext";
import "./Timesheets.css";

const pad = (value) => String(value).padStart(2, "0");
const currentMonth = () => {
  const now = new Date();
  return now.getFullYear() + "-" + pad(now.getMonth() + 1);
};
const monthDates = (month) => {
  const [year, monthNumber] = month.split("-").map(Number);
  const count = new Date(year, monthNumber, 0).getDate();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(year, monthNumber - 1, index + 1);
    return {
      key: year + "-" + pad(monthNumber) + "-" + pad(index + 1),
      label: date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }),
    };
  });
};
const toLocalInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) +
    "T" + pad(date.getHours()) + ":" + pad(date.getMinutes());
};
const toIso = (value) => value ? new Date(value).toISOString() : null;
const durationHours = (start, end, breakMinutes = 0) => {
  if (!start || !end) return null;
  const duration = (new Date(end) - new Date(start) - Number(breakMinutes || 0) * 60000) / 3600000;
  return Number.isFinite(duration) && duration >= 0 ? Number(duration.toFixed(2)) : null;
};
const formatTime = (value) => value
  ? new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  : "—";
const formatHours = (value) => value === null || value === undefined ? "—" : Number(value).toFixed(2);
const formatMoney = (value) => Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function PlannrTimesheets() {
  const { token, user } = useAuth();
  const role = String(user?.role || "").toLowerCase();
  const canEdit = ["developer", "admin", "manager"].includes(role);
  const [month, setMonth] = useState(currentMonth);
  const [employees, setEmployees] = useState([]);
  const [employeeId, setEmployeeId] = useState(role === "staff" ? user?.id || "" : "");
  const [employee, setEmployee] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [manualAttendance, setManualAttendance] = useState([]);
  const [hourlyRate, setHourlyRate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState("Current Period");
  const [selectedTimecard, setSelectedTimecard] = useState(null);
  const [isApproveAllModalOpen, setIsApproveAllModalOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingDay, setEditingDay] = useState(null);
  const [clockIn, setClockIn] = useState("");
  const [clockOut, setClockOut] = useState("");
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("pending");

  const fetchEmployees = useCallback(async () => {
    if (!canEdit) return;
    try {
      const response = await apiClient.get("/employees/all");
      const list = response.data?.employees || [];
      setEmployees(list);
      setEmployeeId((current) => current || list[0]?.id || "");
    } catch (fetchError) {
      setError(fetchError?.response?.data?.error || "Unable to load employees.");
    }
  }, [canEdit]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const fetchTimesheet = useCallback(async () => {
    if (!token || !employeeId) {
      if (!canEdit) setEmployeeId(user?.id || "");
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError("");
      setNotice("");
      const response = await apiClient.get("/attendance/monthly", {
        params: { month, employee_id: employeeId },
        headers: { Authorization: "Bearer " + token },
      });
      const data = response.data || {};
      setEmployee(data.employee || null);
      setShifts(data.shifts || []);
      setManualAttendance(data.manual_attendance || []);
      setHourlyRate(data.hourly_rate === null || data.hourly_rate === undefined ? "" : String(data.hourly_rate));
    } catch (fetchError) {
      setError(fetchError?.response?.data?.error || "Unable to load this monthly timesheet.");
      setShifts([]);
      setManualAttendance([]);
    } finally {
      setLoading(false);
    }
  }, [token, month, employeeId, canEdit, user?.id]);

  useEffect(() => {
    fetchTimesheet();
  }, [fetchTimesheet]);

  const rows = useMemo(() => buildTimecardRows(shifts), [shifts]);

  useEffect(() => {
    if (!selectedTimecard) return;
    const attendance = selectedTimecard.attendance;
    setClockIn(toDateTimeLocal(attendance?.clock_in_at));
    setClockOut(toDateTimeLocal(attendance?.clock_out_at));
    setBreakMinutes(String(attendance?.break_minutes ?? 0));
    setLaborCost(
      attendance?.labor_cost === null || attendance?.labor_cost === undefined
        ? ""
        : String(attendance.labor_cost),
    );
    setAdditionalNotes(attendance?.additional_notes || "");
    setSaveError("");
  }, [selectedTimecard]);

  const previewWorkedHours = calculateWorkedHours(
    clockIn,
    clockOut,
    breakMinutes,
  );
  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        const matchesExceptions =
         
          row.status === "Flagged" ||
          row.status === "Pending";
        let matchesTab = true;
        if (activeTab.includes("Pending"))
          matchesTab = row.status === "Pending";
        else if (activeTab === "Approved Logs")
          matchesTab = row.status === "Approved";
        else if (activeTab.includes("Overtime"))
          matchesTab = row.status === "Flagged" || row.variance.includes("+");
        return matchesExceptions && matchesTab;
      }),
    [rows, activeTab],
  );

  const pendingRows = rows.filter((row) => row.status === "Pending");
  const pendingCount = pendingRows.length;

  const saveAttendance = async (row, nextStatus = "pending") => {
    const payload = {
      clock_in_at: clockIn ? new Date(clockIn).toISOString() : null,
      clock_out_at: clockOut ? new Date(clockOut).toISOString() : null,
      break_minutes: Number(breakMinutes || 0),
      additional_notes: additionalNotes,
      status: nextStatus,
    };
    // An empty labor-cost field means "calculate if not already saved".
    // Existing saved costs are preserved by the API unless explicitly edited.
    if (laborCost.trim() !== "") payload.labor_cost = Number(laborCost);
    await apiClient.put(`/attendance/shift/${row.shiftId}`, payload, {
      headers: { Authorization: `Bearer ${token}` },
    });
    await fetchAttendance();
    setSelectedTimecard(null);
  const days = useMemo(() => {
    const shiftMap = new Map();
    shifts.forEach((shift) => {
      const key = String(shift.shift_date || shift.start_time || "").slice(0, 10);
      if (!shiftMap.has(key)) shiftMap.set(key, []);
      shiftMap.get(key).push(shift);
    });
    const manualMap = new Map(manualAttendance.map((record) => [
      String(record.attendance_date).slice(0, 10), record,
    ]));
    return monthDates(month).map((day) => {
      const dayShifts = shiftMap.get(day.key) || [];
      const shift = dayShifts[0] || null;
      const manual = manualMap.get(day.key) || null;
      const attendance = shift ? {
        clock_in_at: shift.clock_in_at,
        clock_out_at: shift.clock_out_at,
        break_minutes: shift.break_minutes,
        worked_hours: shift.worked_hours,
        status: shift.attendance_status,
        additional_notes: shift.additional_notes,
      } : manual;
      const worked = dayShifts.length
        ? dayShifts.reduce((sum, item) => {
            const itemHours = item.worked_hours !== null && item.worked_hours !== undefined
              ? Number(item.worked_hours)
              : durationHours(item.clock_in_at, item.clock_out_at, item.break_minutes);
            return sum + (itemHours || 0);
          }, 0)
        : manual
          ? (manual.worked_hours !== null && manual.worked_hours !== undefined
              ? Number(manual.worked_hours)
              : durationHours(manual.clock_in_at, manual.clock_out_at, manual.break_minutes)) || 0
          : 0;
      const scheduled = dayShifts.reduce((total, item) => {
        const hours = durationHours(item.start_time, item.end_time, 0);
        return total + (hours || 0);
      }, 0);
      return { ...day, shifts: dayShifts, shift, manual, attendance, worked, scheduled };
    });
  }, [month, shifts, manualAttendance]);

  const totalHours = days.reduce((sum, day) => sum + (day.worked || 0), 0);
  const numericRate = hourlyRate.trim() === "" ? null : Number(hourlyRate);
  const totalEarnings = numericRate === null || !Number.isFinite(numericRate) ? null : totalHours * numericRate;

  const openEditor = (day) => {
    if (!canEdit) return;
    const attendance = day.attendance || {};
    setEditingDay(day);
    setClockIn(toLocalInput(attendance.clock_in_at));
    setClockOut(toLocalInput(attendance.clock_out_at));
    setBreakMinutes(String(attendance.break_minutes ?? 0));
    setNotes(attendance.additional_notes || "");
    setStatus(attendance.status || "pending");
    setError("");
    setNotice("");
  };

  const saveDay = async () => {
    if (!editingDay || !employeeId) return;
    try {
      setSaving(true);
      setError("");
      const payload = {
        clock_in_at: toIso(clockIn),
        clock_out_at: toIso(clockOut),
        break_minutes: Number(breakMinutes || 0),
        additional_notes: notes,
        status,
      };
      if (editingDay.shift) {
        await apiClient.put("/attendance/shift/" + encodeURIComponent(editingDay.shift.shift_id), payload);
      } else {
        await apiClient.put(
          "/attendance/manual/" + encodeURIComponent(employeeId) + "/" + editingDay.key,
          payload,
        );
      }
      setEditingDay(null);
      setNotice("Attendance saved.");
      await fetchTimesheet();
    } catch (saveError) {
      setError(saveError?.response?.data?.error || "Unable to save attendance.");
    } finally {
      setSaving(false);
    }
  };

  const saveRate = async () => {
    if (!canEdit || !employeeId || hourlyRate.trim() === "" || !Number.isFinite(Number(hourlyRate)) || Number(hourlyRate) < 0) {
      setError("Enter a valid non-negative hourly rate.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      await apiClient.put("/attendance/monthly-rate/" + encodeURIComponent(employeeId) + "/" + month, {
        hourly_rate: Number(hourlyRate),
      });
      setNotice("Hourly rate saved for " + month + ".");
      await fetchTimesheet();
    } catch (saveError) {
      setError(saveError?.response?.data?.error || "Unable to save the monthly hourly rate.");
    } finally {
      setSaving(false);
    }
  };

  const changeMonth = (direction) => {
    const [year, monthNumber] = month.split("-").map(Number);
    const date = new Date(year, monthNumber - 1 + direction, 1);
    setMonth(date.getFullYear() + "-" + pad(date.getMonth() + 1));
  };

  const previewHours = durationHours(clockIn, clockOut, breakMinutes);

  return (
    <>
      <div className="pt-tabs">
        {[
          "Current Period",
          "Pending Approval",
          "Approved Logs",
          "Overtime & Discrepancies",
        ].map((tab) => (
          <button
            key={tab}
            className={activeTab === tab ? "is-active" : ""}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
            {tab === "Pending Approval" ? ` (${pendingCount})` : ""}
          </button>
        ))}
      </div>

      <div className="pt-page">
        {/* <AuditBar
          onApproveAll={() => setIsApproveAllModalOpen(true)}
          pendingCount={pendingCount}
        /> */}
        <section className="pt-table-section">
          <div className="pt-table-heading">
            <div>
              <h2>Timecard audit</h2>
              <p>
                Validate scheduled and recorded hours before payroll closes.
              </p>
            </div>
            <div className="pt-table-tools">
            
              {/* adding style to this button to hover  */}
              <button onClick={() => fetchAttendance()}>
                <RefreshCw size={15} /> Refresh{" "}
              </button>
            </div>
          </div>

          <div className="pt-table-card">
            <div className="pt-table-scroll-wrapper">
              <div className="pt-table-head">
                <span>EMPLOYEE</span>
                <span>DATE</span>
                <span>SCHEDULED</span>
                <span>RECORDED TIME</span>
                <span>WORKED</span>
                <span>VARIANCE</span>
                <span>STATUS</span>
                <span />
              </div>
              {loading && (
                <div className="pt-empty-state">
                  <Clock3 size={24} />
                  <strong>Loading timecards…</strong>
                </div>
              )}
              {!loading && loadError && (
                <div className="pt-empty-state">
                  <AlertTriangle size={24} />
                  <strong>Could not load timecards</strong>
                  <span>{loadError}</span>
                </div>
              )}
              {!loading &&
                !loadError &&
                filteredRows.map((row) => (
                  <TimecardRow
                    key={row.id}
                    row={row}
                    onInspect={setSelectedTimecard}
                  />
                ))}
              {!loading && !loadError && !filteredRows.length && (
                <div className="pt-empty-state">
                  <Clock3 size={24} />
                  <strong>No timecards found</strong>
                  <span>Try resetting your search or exception filters.</span>
                </div>
              )}
    <div className="pt-monthly-page">
      <header className="pt-monthly-header">
        <div>
          <h1>Monthly Timesheet</h1>
          <p>Daily scheduled shifts, actual attendance and paid hours.</p>
        </div>
        <button className="pt-monthly-refresh" type="button" onClick={fetchTimesheet} disabled={loading}>
          <RefreshCw size={15} /> Refresh
        </button>
      </header>

      <section className="pt-monthly-controls">
        <div className="pt-month-switcher">
          <button type="button" aria-label="Previous month" onClick={() => changeMonth(-1)}><ChevronLeft size={18} /></button>
          <label>
            <CalendarDays size={16} />
            <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
          </label>
          <button type="button" aria-label="Next month" onClick={() => changeMonth(1)}><ChevronRight size={18} /></button>
        </div>
        {canEdit ? (
          <label className="pt-monthly-employee">
            Employee
            <select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}>
              <option value="">Select employee</option>
              {employees.map((item) => <option key={item.id} value={item.id}>{item.full_name} · {item.role}</option>)}
            </select>
          </label>
        ) : (
          <div className="pt-monthly-employee-name">{user?.full_name || "My timesheet"}</div>
        )}
      </section>

      {error && <p className="pt-monthly-message is-error">{error}</p>}
      {notice && <p className="pt-monthly-message">{notice}</p>}

      <section className="pt-monthly-summary">
        <div><span>Employee</span><strong>{employee?.full_name || "—"}</strong></div>
        <div><span>Total Hours Paid</span><strong>{totalHours.toFixed(2)} h</strong></div>
        <div className="pt-monthly-rate">
          <span>Hourly Wage</span>
          {canEdit ? (
            <div className="pt-rate-input">
              <input type="number" min="0" step="0.01" value={hourlyRate} onChange={(event) => setHourlyRate(event.target.value)} placeholder="Enter rate" />
              <button type="button" onClick={saveRate} disabled={saving || !employeeId}>Save</button>
            </div>
          ) : <strong>{numericRate === null ? "Not set" : formatMoney(numericRate)}</strong>}
        </div>
        <div><span>Total Earnings</span><strong>{totalEarnings === null ? "Set monthly wage" : formatMoney(totalEarnings)}</strong></div>
      </section>

      <section className="pt-monthly-table-card">
        <div className="pt-monthly-table-scroll">
          <table className="pt-monthly-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Scheduled shift</th>
                <th>Actual clock-in</th>
                <th>Actual clock-out</th>
                <th>Break</th>
                <th>Hours paid</th>
                <th>Status</th>
                {canEdit && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={canEdit ? 8 : 7} className="pt-monthly-empty">Loading monthly timesheet…</td></tr>
              ) : !employeeId ? (
                <tr><td colSpan={canEdit ? 8 : 7} className="pt-monthly-empty">Select an employee to view the timesheet.</td></tr>
              ) : days.map((day) => (
                <tr key={day.key} className={day.attendance ? "has-attendance" : ""}>
                  <td><strong>{day.label}</strong></td>
                  <td>
                    {day.shifts.length
                      ? day.shifts.map((shift) => (
                        <div key={shift.shift_id} className="pt-scheduled-time">
                          {formatTime(shift.start_time)} – {formatTime(shift.end_time)}
                        </div>
                      ))
                      : <span className="pt-muted">—</span>}
                  </td>
                  <td>{formatTime(day.attendance?.clock_in_at)}</td>
                  <td>{formatTime(day.attendance?.clock_out_at)}</td>
                  <td>{day.attendance ? Number(day.attendance.break_minutes || 0) + " min" : "—"}</td>
                  <td><strong>{formatHours(day.worked)}</strong></td>
                  <td><span className={"pt-monthly-status " + (day.attendance?.status || "empty")}>{day.attendance?.status || "—"}</span></td>
                  {canEdit && <td><button className="pt-monthly-edit" type="button" onClick={() => openEditor(day)}>Edit</button></td>}
                </tr>
              ))}
            </tbody>
            {!loading && employeeId && (
              <tfoot>
                <tr>
                  <td colSpan="5">Monthly total</td>
                  <td><strong>{totalHours.toFixed(2)} h</strong></td>
                  <td colSpan={canEdit ? 2 : 1}>{totalEarnings === null ? "Earnings unavailable" : "Earnings: " + formatMoney(totalEarnings)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {editingDay && (
        <div className="pt-modal-backdrop" onClick={() => !saving && setEditingDay(null)}>
          <section className="pt-modal-card pt-monthly-editor" onClick={(event) => event.stopPropagation()}>
            <header className="pt-modal-header">
              <div><h2>Edit attendance</h2><p>{editingDay.label} · {editingDay.shift ? "Scheduled shift" : "Manual attendance (no scheduled shift)"}</p></div>
              <button className="pt-close-btn" type="button" onClick={() => setEditingDay(null)} disabled={saving}><X size={18} /></button>
            </header>
            {!editingDay.shift && <p className="pt-manual-note">Saving creates a manual attendance record for this date. No scheduled shift will be created.</p>}
            <div className="pt-monthly-editor-grid">
              <label>Clock-in<input type="datetime-local" value={clockIn} onChange={(event) => setClockIn(event.target.value)} /></label>
              <label>Clock-out<input type="datetime-local" value={clockOut} onChange={(event) => setClockOut(event.target.value)} /></label>
              <label>Break (minutes)<input type="number" min="0" step="1" value={breakMinutes} onChange={(event) => setBreakMinutes(event.target.value)} /></label>
              <label>Hours paid<input readOnly value={previewHours === null ? "—" : previewHours.toFixed(2)} /></label>
              <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="absent">Absent</option></select></label>
              <label className="wide">Additional notes<textarea rows="3" value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
            </div>
            {error && <p className="pt-monthly-message is-error">{error}</p>}
            <footer className="pt-modal-actions">
              <button className="pt-outline-btn" type="button" onClick={() => setEditingDay(null)} disabled={saving}>Cancel</button>
              <button className="pt-primary-btn" type="button" onClick={saveDay} disabled={saving}><Save size={15} /> {saving ? "Saving…" : "Save attendance"}</button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
