import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Clock3, RefreshCw, Save, X } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/authContext";
import PayrollManagement from "./PayrollManagement";
import "./Timesheets.css";

const pad = (value) => String(value).padStart(2, "0");

const getCurrentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
};

const getPreviousMonth = (value) => {
  const [year, monthNumber] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, monthNumber - 2, 1));
  return date.toISOString().slice(0, 7);
};

const getMonthDays = (month) => {
  const [year, monthNumber] = month.split("-").map(Number);
  const count = new Date(year, monthNumber, 0).getDate();

  return Array.from({ length: count }, (_, index) => {
    const date = new Date(year, monthNumber - 1, index + 1);
    return {
      key: `${year}-${pad(monthNumber)}-${pad(index + 1)}`,
      label: date.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
    };
  });
};

const toLocalDateTimeInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const toIsoOrNull = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const calculateHours = (clockIn, clockOut, breakMinutes = 0) => {
  if (!clockIn || !clockOut) return null;
  const duration =
    (new Date(clockOut).getTime() -
      new Date(clockIn).getTime() -
      Number(breakMinutes || 0) * 60000) /
    3600000;
  return Number.isFinite(duration) && duration >= 0
    ? Number(duration.toFixed(2))
    : null;
};

const formatTime = (value) =>
  value
    ? new Date(value).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const formatMoney = (value) =>
  Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.error ||
  error?.response?.data?.message ||
  fallback;

export default function Timesheets() {
  const { user } = useAuth();
  const role = String(user?.role || "").toLowerCase();
  const canManageTimesheets = ["developer", "admin", "manager"].includes(role);

  const [month, setMonth] = useState(getCurrentMonth);
  const [employees, setEmployees] = useState([]);
  const [employeeId, setEmployeeId] = useState(
    role === "staff" ? user?.id || "" : "",
  );
  const [employee, setEmployee] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [manualAttendance, setManualAttendance] = useState([]);
  const [hourlyRate, setHourlyRate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingRecord, setEditingRecord] = useState(null);
  const [showPayrollReview, setShowPayrollReview] = useState(false);
  const [expandedDays, setExpandedDays] = useState({});
  const toggleDay = (dateKey) => {
    setExpandedDays((current) => ({
      ...current,
      [dateKey]: !current[dateKey],
    }));
  };

  const [clockIn, setClockIn] = useState("");
  const [clockOut, setClockOut] = useState("");
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [attendanceStatus, setAttendanceStatus] = useState("pending");
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [laborCost, setLaborCost] = useState("");

  useEffect(() => {
    if (!editingRecord && !showPayrollReview) return undefined;

    const previousOverflow = document.body.style.overflow;
    const mainScrollContainer = document.querySelector(".pln-layout-main");
    const previousMainOverflow = mainScrollContainer?.style.overflowY;

    document.body.style.overflow = "hidden";
    if (mainScrollContainer) mainScrollContainer.style.overflowY = "hidden";

    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      if (document.querySelector(".pm-overlay")) return;

      if (showPayrollReview) {
        setShowPayrollReview(false);
      } else {
        setEditingRecord(null);
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      if (mainScrollContainer) {
        mainScrollContainer.style.overflowY = previousMainOverflow || "";
      }
      document.removeEventListener("keydown", handleEscape);
    };
  }, [editingRecord, showPayrollReview]);

  const monthDays = useMemo(() => getMonthDays(month), [month]);

  const fetchEmployees = useCallback(async () => {
    if (!canManageTimesheets) return;

    try {
      const response = await apiClient.get("/employees/all");
      const list = [...(response.data?.employees || [])].sort((a, b) =>
        String(a.full_name || a.email || "").localeCompare(
          String(b.full_name || b.email || ""),
          undefined,
          { sensitivity: "base", numeric: true },
        ),
      );
      setEmployees(list);
      setEmployeeId((currentId) => {
        if (currentId && list.some((item) => item.id === currentId)) {
          return currentId;
        }
        return list[0]?.id || "";
      });
    } catch (fetchError) {
      setError(getErrorMessage(fetchError, "Unable to load employees."));
    }
  }, [canManageTimesheets]);

  const fetchTimesheet = useCallback(async () => {
    if (!employeeId) {
      setEmployee(null);
      setShifts([]);
      setManualAttendance([]);
      setHourlyRate("");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");
      const response = await apiClient.get("/attendance/monthly", {
        params: {
          month,
          ...(canManageTimesheets ? { employee_id: employeeId } : {}),
        },
      });
      const data = response.data || {};
      setEmployee(data.employee || null);
      setShifts(Array.isArray(data.shifts) ? data.shifts : []);
      setManualAttendance(
        Array.isArray(data.manual_attendance) ? data.manual_attendance : [],
      );
      setHourlyRate(
        data.hourly_rate === null || data.hourly_rate === undefined
          ? ""
          : String(data.hourly_rate),
      );
    } catch (fetchError) {
      setError(
        getErrorMessage(fetchError, "Unable to load this monthly timesheet."),
      );
      setEmployee(null);
      setShifts([]);
      setManualAttendance([]);
    } finally {
      setLoading(false);
    }
  }, [month, employeeId, canManageTimesheets]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  useEffect(() => {
    fetchTimesheet();
  }, [fetchTimesheet]);

  const rows = useMemo(() => {
    const shiftsByDate = new Map();
    shifts.forEach((shift) => {
      const dateKey = String(shift.shift_date || shift.start_time || "").slice(
        0,
        10,
      );
      if (!shiftsByDate.has(dateKey)) shiftsByDate.set(dateKey, []);
      shiftsByDate.get(dateKey).push(shift);
    });

    const manualByDate = new Map(
      manualAttendance.map((record) => [
        String(record.attendance_date).slice(0, 10),
        record,
      ]),
    );

    return monthDays.flatMap((day) => {
      const dayShifts = shiftsByDate.get(day.key) || [];
      const manual = manualByDate.get(day.key) || null;

      if (dayShifts.length) {
        return dayShifts.map((shift, index) => ({
          key: `${day.key}-shift-${shift.shift_id}`,
          dateKey: day.key,
          dateLabel: day.label,
          shift,
          manual: null,
          isFirstOfDay: index === 0,
        }));
      }

      return [
        {
          key: `${day.key}-manual`,
          dateKey: day.key,
          dateLabel: day.label,
          shift: null,
          manual,
          isFirstOfDay: true,
        },
      ];
    });
  }, [monthDays, shifts, manualAttendance]);

  const totalHours = useMemo(() => {
    const scheduledHours = shifts.reduce((total, shift) => {
      const hours =
        shift.worked_hours !== null && shift.worked_hours !== undefined
          ? Number(shift.worked_hours)
          : calculateHours(
              shift.clock_in_at,
              shift.clock_out_at,
              shift.break_minutes,
            );
      return total + (Number.isFinite(hours) ? hours : 0);
    }, 0);

    const manualHours = manualAttendance.reduce((total, record) => {
      const hours =
        record.worked_hours !== null && record.worked_hours !== undefined
          ? Number(record.worked_hours)
          : calculateHours(
              record.clock_in_at,
              record.clock_out_at,
              record.break_minutes,
            );
      return total + (Number.isFinite(hours) ? hours : 0);
    }, 0);

    return scheduledHours + manualHours;
  }, [shifts, manualAttendance]);

  const numericRate =
    hourlyRate.trim() === "" ? null : Number(hourlyRate);

  const monthlyLaborCost = useMemo(() => {
    const records = [...shifts, ...manualAttendance];
    let total = 0;
    let incomplete = false;

    records.forEach((record) => {
      const hours =
        record.worked_hours !== null && record.worked_hours !== undefined
          ? Number(record.worked_hours)
          : calculateHours(
              record.clock_in_at,
              record.clock_out_at,
              record.break_minutes,
            );
      const cost = record.labor_cost;

      if (cost !== null && cost !== undefined && cost !== "") {
        const numericCost = Number(cost);
        if (Number.isFinite(numericCost)) {
          total += numericCost;
        } else if (Number.isFinite(hours) && hours > 0) {
          incomplete = true;
        }
      } else if (Number.isFinite(hours) && hours > 0) {
        incomplete = true;
      }
    });

    return { total: Number(total.toFixed(2)), incomplete };
  }, [shifts, manualAttendance]);

  const openEditor = (row) => {
    if (!canManageTimesheets) return;

    setShowPayrollReview(false);
    const record = row.shift || row.manual || {};
    setEditingRecord(row);
    setClockIn(toLocalDateTimeInput(record.clock_in_at));
    setClockOut(toLocalDateTimeInput(record.clock_out_at));
    setBreakMinutes(String(record.break_minutes ?? 0));
    setAttendanceStatus(record.attendance_status || record.status || "pending");
    setAdditionalNotes(record.additional_notes || "");
    setLaborCost(
      record.labor_cost === null || record.labor_cost === undefined
        ? ""
        : String(record.labor_cost),
    );
    setError("");
    setNotice("");
  };

  const closeEditor = () => {
    if (saving) return;
    setEditingRecord(null);
  };

  const saveAttendance = async (event) => {
    event.preventDefault();
    if (!editingRecord || !employeeId) return;

    const parsedBreak = Number(breakMinutes);
    if (!Number.isInteger(parsedBreak) || parsedBreak < 0) {
      setError("Break minutes must be a non-negative whole number.");
      return;
    }

    const clockInIso = toIsoOrNull(clockIn);
    const clockOutIso = toIsoOrNull(clockOut);
    if (clockIn && !clockInIso) {
      setError("Enter a valid clock-in time.");
      return;
    }
    if (clockOut && !clockOutIso) {
      setError("Enter a valid clock-out time.");
      return;
    }
    if (clockOutIso && !clockInIso) {
      setError("Clock-in is required when clock-out is provided.");
      return;
    }
    if (
      clockInIso &&
      clockOutIso &&
      new Date(clockOutIso) <= new Date(clockInIso)
    ) {
      setError("Clock-out must be after clock-in.");
      return;
    }
    if (
      laborCost.trim() !== "" &&
      (!Number.isFinite(Number(laborCost)) || Number(laborCost) < 0)
    ) {
      setError("Labor cost must be a non-negative number.");
      return;
    }

    const payload = {
      clock_in_at: clockInIso,
      clock_out_at: clockOutIso,
      break_minutes: parsedBreak,
      status: attendanceStatus,
      additional_notes: additionalNotes.trim() || null,
    };
    if (laborCost.trim() !== "") payload.labor_cost = Number(laborCost);

    try {
      setSaving(true);
      setError("");

      if (editingRecord.shift) {
        await apiClient.put(
          `/attendance/shift/${encodeURIComponent(editingRecord.shift.shift_id)}`,
          payload,
        );
      } else {
        await apiClient.put(
          `/attendance/manual/${encodeURIComponent(employeeId)}/${editingRecord.dateKey}`,
          payload,
        );
      }

      setEditingRecord(null);
      setNotice("Attendance saved.");
      await fetchTimesheet();
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Unable to save attendance."));
    } finally {
      setSaving(false);
    }
  };

  const saveRate = async () => {
    if (
      !canManageTimesheets ||
      !employeeId ||
      hourlyRate.trim() === "" ||
      !Number.isFinite(Number(hourlyRate)) ||
      Number(hourlyRate) < 0
    ) {
      setError("Enter a valid non-negative hourly rate.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      await apiClient.put(
        `/attendance/monthly-rate/${encodeURIComponent(employeeId)}/${month}`,
        { hourly_rate: Number(hourlyRate) },
      );
      setNotice(`Hourly rate saved for ${month}.`);
      await fetchTimesheet();
    } catch (saveError) {
      setError(
        getErrorMessage(saveError, "Unable to save the monthly hourly rate."),
      );
    } finally {
      setSaving(false);
    }
  };

  const changeMonth = (direction) => {
    const [year, monthNumber] = month.split("-").map(Number);
    const date = new Date(year, monthNumber - 1 + direction, 1);
    setMonth(`${date.getFullYear()}-${pad(date.getMonth() + 1)}`);
  };

  const openPayrollReview = () => {
    if (!canManageTimesheets || !employeeId || !employee?.organization_id) return;
    setEditingRecord(null);
    setShowPayrollReview(true);
  };

  const getRowHours = (row) => {
    const record = row.shift || row.manual;
    if (!record) return null;
    if (record.worked_hours !== null && record.worked_hours !== undefined) {
      return Number(record.worked_hours);
    }
    return calculateHours(
      record.clock_in_at,
      record.clock_out_at,
      record.break_minutes,
    );
  };

  const getRowStatus = (row) =>
    row.shift?.attendance_status || row.manual?.status || "";

  const getRowLaborCost = (row) => {
    const value = row.shift?.labor_cost ?? row.manual?.labor_cost;
    return value === null || value === undefined ? "—" : formatMoney(value);
  };

  return (
    <div className="pt-monthly-page">
      <header className="pt-monthly-header">
        <div>
          <h1>Monthly Timesheet</h1>
          <p>Scheduled shifts, recorded attendance and monthly earnings.</p>
        </div>

      </header>

      <section className="pt-monthly-controls">
        <div className="pt-month-switcher">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => changeMonth(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <label>
            <CalendarDays size={16} />
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </label>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => changeMonth(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>

        {canManageTimesheets ? (
          <label className="pt-monthly-employee">
            Employee
            <select
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
            >
              <option value="">Select employee</option>
              {employees.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name} · {item.role}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="pt-monthly-employee-name">
            {user?.full_name || "My timesheet"}
          </div>
        )}
        <button
          className="pt-monthly-refresh"
          type="button"
          onClick={fetchTimesheet}
          disabled={loading}
          aria-label="Refresh timesheet"
        >
          <RefreshCw size={15} />
          <span>Refresh</span>
        </button>
      </section>

      {error && <p className="pt-monthly-message is-error">{error}</p>}
      {notice && <p className="pt-monthly-message">{notice}</p>}

      <section className="pt-monthly-summary">
        <div>
          <span>Employee</span>
          <strong>{employee?.full_name || "—"}</strong>
        </div>
        <div>
          <span>Total Hours Paid</span>
          <strong>{totalHours.toFixed(2)} h</strong>
        </div>
        <div className="pt-monthly-rate">
          <span>Monthly Hourly Rate</span>
          {canManageTimesheets ? (
            <div className="pt-rate-input">
              <input
                type="number"
                min="0"
                step="0.01"
                value={hourlyRate}
                onChange={(event) => setHourlyRate(event.target.value)}
                placeholder="Enter rate"
                aria-label="Monthly hourly rate"
              />
              <button
                type="button"
                onClick={saveRate}
                disabled={saving || !employeeId}
              >
                Save
              </button>
            </div>
          ) : (
            <strong>
              {numericRate === null ? "Not set" : formatMoney(numericRate)}
            </strong>
          )}
        </div>
      </section>

      {canManageTimesheets && month === getCurrentMonth() && (
        <div className="pt-payroll-month-prompt">
          <div>
            <strong>Previous month payroll review</strong>
            <span>Review this employee's timesheet and payroll for {getPreviousMonth(month)}.</span>
          </div>
          <button type="button" onClick={() => setMonth(getPreviousMonth(month))}>
            Review {getPreviousMonth(month)}
          </button>
        </div>
      )}

      {canManageTimesheets && (
        <div className="pt-payroll-review-bar">
          <div>
            <strong>Payroll review</strong>
            <span>Review this employee's selected month and use the existing payroll approval process.</span>
          </div>
          <button
            type="button"
            onClick={openPayrollReview}
            disabled={loading || !employeeId || !employee?.organization_id}
          >
            <ClipboardCheck size={16} />
            Review &amp; Approve Payroll
          </button>
        </div>
      )}

      {showPayrollReview && canManageTimesheets && employee?.organization_id && createPortal(
        <div
          className="pt-payroll-modal-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowPayrollReview(false);
          }}
        >
          <section
            className="pt-payroll-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pt-payroll-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <h2 id="pt-payroll-modal-title">Review &amp; Approve Payroll</h2>
                <p>{employee.full_name} · {month}</p>
              </div>
              <button
                type="button"
                className="pt-payroll-modal-close"
                onClick={() => setShowPayrollReview(false)}
                aria-label="Close payroll review"
              >
                <X size={19} />
              </button>
            </header>
            <div className="pt-payroll-modal-content">
              <PayrollManagement
                organizationId={employee.organization_id}
                month={month}
                isDeveloper={role === "developer"}
                initialEmployeeId={employeeId}
                embedded
              />
            </div>
          </section>
        </div>,
        document.body
      )}

      <section className="pt-monthly-days" aria-label="Daily timesheets">
        {loading ? (
          <div className="pt-monthly-day-empty">Loading monthly timesheet…</div>
        ) : !employeeId ? (
          <div className="pt-monthly-day-empty">
            {canManageTimesheets
              ? "Select an employee to view the timesheet."
              : "Your account could not be identified."}
          </div>
        ) : (
          monthDays.map((day) => {
            const dayRows = rows.filter((row) => row.dateKey === day.key);
            const isExpanded = Boolean(expandedDays[day.key]);
            const dayHours = dayRows.reduce((total, row) => {
              const hours = getRowHours(row);
              return total + (Number.isFinite(hours) ? hours : 0);
            }, 0);
            const firstRecord = dayRows.find((row) => row.shift || row.manual);
            const firstAttendance = firstRecord
              ? formatTime((firstRecord.shift || firstRecord.manual)?.clock_in_at)
              : "—";

            return (
              <article className="pt-monthly-day" key={day.key}>
                <button
                  type="button"
                  className="pt-monthly-day-toggle"
                  onClick={() => toggleDay(day.key)}
                  aria-expanded={isExpanded}
                >
                  <span className="pt-monthly-day-chevron">
                    {isExpanded ? "▾" : "▸"}
                  </span>
                  <strong>{day.label}</strong>
                  <span className="pt-monthly-day-meta">
                    <Clock3 size={12} />
                    {firstAttendance}
                  </span>
                  <span className="pt-monthly-day-hours">
                    {dayHours > 0 ? `${dayHours.toFixed(2)} h` : "00:00"}
                  </span>
                </button>

                {isExpanded && (
                  <div className="pt-monthly-day-content">
                    {dayRows.map((row) => {
                      const record = row.shift || row.manual;
                      const hours = getRowHours(row);
                      const statusValue = getRowStatus(row);
                      return (
                        <div className="pt-monthly-day-record" key={row.key}>
                          <div className="pt-monthly-day-record-heading">
                            <strong>
                              {row.shift
                                ? row.shift.shift_name || "Scheduled shift"
                                : row.manual
                                  ? "Manual attendance"
                                  : "No scheduled shift"}
                            </strong>
                            {row.shift && (
                              <span>
                                {formatTime(row.shift.start_time)} – {formatTime(row.shift.end_time)}
                              </span>
                            )}
                          </div>
                          <div className="pt-monthly-day-fields">
                            <div><span>In</span><strong>{formatTime(record?.clock_in_at)}</strong></div>
                            <div><span>Out</span><strong>{formatTime(record?.clock_out_at)}</strong></div>
                            <div><span>Break</span><strong>{record ? `${Number(record.break_minutes || 0)} min` : "—"}</strong></div>
                            <div><span>Hrs paid</span><strong>{hours === null ? "—" : `${hours.toFixed(2)} h`}</strong></div>
                            <div><span>Labor cost</span><strong>{getRowLaborCost(row)}</strong></div>
                            <div><span>Status</span><strong className={"pt-monthly-status " + (statusValue || "empty")}>{statusValue || "—"}</strong></div>
                          </div>
                          {canManageTimesheets && (
                            <button
                              className="pt-monthly-edit"
                              type="button"
                              onClick={() => openEditor(row)}
                            >
                              {record ? "Edit details" : "Add attendance"}
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {canManageTimesheets && dayRows.length === 1 && !dayRows[0].shift && !dayRows[0].manual && (
                      <div className="pt-monthly-day-actions">
                        <span>No attendance recorded</span>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
        {!loading && employeeId && (
          <div className="pt-monthly-days-total">
            <span>Monthly total</span>
            <strong>{totalHours.toFixed(2)} h</strong>
            <span>Labor cost: {monthlyLaborCost.incomplete ? "Incomplete" : formatMoney(monthlyLaborCost.total)}</span>
          </div>
        )}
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
                <th>Labor cost</th>
                <th>Status</th>
                {canManageTimesheets && <th>Action</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan={canManageTimesheets ? 9 : 8}
                    className="pt-monthly-empty"
                  >
                    Loading monthly timesheet…
                  </td>
                </tr>
              ) : !employeeId ? (
                <tr>
                  <td
                    colSpan={canManageTimesheets ? 9 : 8}
                    className="pt-monthly-empty"
                  >
                    {canManageTimesheets
                      ? "Select an employee to view the timesheet."
                      : "Your account could not be identified."}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const record = row.shift || row.manual;
                  const statusValue = getRowStatus(row);
                  return (
                    <tr
                      key={row.key}
                      className={record ? "has-attendance" : ""}
                    >
                      <td>
                        {row.isFirstOfDay ? (
                          <strong>{row.dateLabel}</strong>
                        ) : (
                          <span className="pt-muted">Same day</span>
                        )}
                      </td>
                      <td>
                        {row.shift ? (
                          <div className="pt-scheduled-time">
                            {formatTime(row.shift.start_time)} –{" "}
                            {formatTime(row.shift.end_time)}
                            {row.shift.shift_name
                              ? ` · ${row.shift.shift_name}`
                              : ""}
                          </div>
                        ) : row.manual ? (
                          <span className="pt-muted">Manual attendance</span>
                        ) : (
                          <span className="pt-muted">No scheduled shift</span>
                        )}
                      </td>
                      <td>{formatTime(record?.clock_in_at)}</td>
                      <td>{formatTime(record?.clock_out_at)}</td>
                      <td>
                        {record
                          ? `${Number(record.break_minutes || 0)} min`
                          : "—"}
                      </td>
                      <td>
                        <strong>
                          {getRowHours(row) === null
                            ? "—"
                            : `${getRowHours(row).toFixed(2)} h`}
                        </strong>
                      </td>
                      <td>{getRowLaborCost(row)}</td>
                      <td>
                        <span
                          className={
                            "pt-monthly-status " +
                            (statusValue || "empty")
                          }
                        >
                          {statusValue || "—"}
                        </span>
                      </td>
                      {canManageTimesheets && (
                        <td>
                          <button
                            className="pt-monthly-edit"
                            type="button"
                            onClick={() => openEditor(row)}
                          >
                            {record ? "Edit" : "Add"}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
            {!loading && employeeId && (
              <tfoot>
                <tr>
                  <td colSpan="5">Monthly total</td>
                  <td>
                    <strong>{totalHours.toFixed(2)} h</strong>
                  </td>
                  <td>
                    <strong>
                      {monthlyLaborCost.incomplete
                        ? "Incomplete"
                        : formatMoney(monthlyLaborCost.total)}
                    </strong>
                  </td>
                  <td colSpan={canManageTimesheets ? 2 : 1}></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {editingRecord && createPortal(
        <div
          className="pt-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditor();
          }}
        >
          <form
            className="pt-modal-card pt-monthly-editor"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pt-attendance-modal-title"
            onSubmit={saveAttendance}
          >
            <header className="pt-modal-header">
              <div>
                <h2 id="pt-attendance-modal-title">{editingRecord.shift ? "Edit attendance" : "Manual attendance"}</h2>
                <p>
                  {employee?.full_name || "Employee"} · {editingRecord.dateLabel}
                  {editingRecord.shift?.shift_name
                    ? ` · ${editingRecord.shift.shift_name}`
                    : ""}
                </p>
              </div>
              <button
                className="pt-close-btn"
                type="button"
                onClick={closeEditor}
                aria-label="Close attendance editor"
                disabled={saving}
              >
                <X size={18} />
              </button>
            </header>

            {!editingRecord.shift && (
              <p className="pt-manual-note">
                No scheduled shift exists for this date. This entry will be
                saved as manual attendance.
              </p>
            )}

            <div className="pt-monthly-editor-grid">
              <label>
                Clock-in
                <input
                  type="datetime-local"
                  value={clockIn}
                  onChange={(event) => setClockIn(event.target.value)}
                />
              </label>
              <label>
                Clock-out
                <input
                  type="datetime-local"
                  value={clockOut}
                  onChange={(event) => setClockOut(event.target.value)}
                />
              </label>
              <label>
                Break (minutes)
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={breakMinutes}
                  onChange={(event) => setBreakMinutes(event.target.value)}
                />
              </label>
              <label>
                Worked hours
                <input
                  type="text"
                  readOnly
                  value={
                    calculateHours(clockIn, clockOut, breakMinutes) === null
                      ? "—"
                      : calculateHours(clockIn, clockOut, breakMinutes).toFixed(2)
                  }
                />
              </label>
              <label>
                Attendance status
                <select
                  value={attendanceStatus}
                  onChange={(event) => setAttendanceStatus(event.target.value)}
                >
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="absent">Absent</option>
                </select>
              </label>
              <label>
                Labor cost
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={laborCost}
                  onChange={(event) => setLaborCost(event.target.value)}
                  placeholder="Auto-calculate if blank"
                />
              </label>
              <label className="wide">
                Notes
                <textarea
                  rows="2"
                  value={additionalNotes}
                  onChange={(event) => setAdditionalNotes(event.target.value)}
                  placeholder="Add a note..."
                />
              </label>
            </div>

            {error && <p className="pt-save-error">{error}</p>}

            <div className="pt-modal-actions">
              <button
                className="pt-outline-btn"
                type="button"
                onClick={closeEditor}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                className="pt-primary-btn"
                type="submit"
                disabled={saving}
              >
                <Save size={15} />
                {saving ? "Saving…" : "Save attendance"}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
    </div>
  );
}
