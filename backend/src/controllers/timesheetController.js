import db from "../config/database.js";

const canManage = (user, organizationId) =>
  user?.role === "developer" ||
  (["admin", "manager"].includes(user?.role) && user.organizationId === organizationId);

const monthBounds = (month) => {
  if (!/^\d{4}-\d{2}$/.test(String(month || ""))) return null;
  const [year, monthNumber] = month.split("-").map(Number);
  if (monthNumber < 1 || monthNumber > 12) return null;
  return {
    start: month + "-01",
    end: new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10),
  };
};

export const getMonthlyTimesheet = async (req, res) => {
  try {
    const bounds = monthBounds(req.query.month);
    if (!bounds) return res.status(400).json({ error: "Month must use YYYY-MM format." });
    const employeeId = req.user.role === "staff" ? req.user.id : String(req.query.employee_id || "");
    if (!employeeId) return res.status(400).json({ error: "Choose an employee." });

    const employeeResult = await db.query(
      "SELECT id, full_name, role, organization_id FROM users WHERE id = $1",
      [employeeId],
    );
    if (!employeeResult.rows.length) return res.status(404).json({ error: "Employee not found." });
    const employee = employeeResult.rows[0];

    if (req.user.role === "staff" && employee.id !== req.user.id) {
      return res.status(403).json({ error: "You can only view your own timesheet." });
    }
    if (req.user.role !== "staff" && !canManage(req.user, employee.organization_id)) {
      return res.status(403).json({ error: "You cannot access this employee's timesheet." });
    }

    const [shiftResult, manualResult, rateResult] = await Promise.all([
      db.query(
        "SELECT s.id AS shift_id, s.name AS shift_name, s.start_time, s.start_time::date AS shift_date, s.end_time, " +
        "s.status AS shift_status, a.id AS attendance_id, a.clock_in_at, a.clock_out_at, " +
        "a.break_minutes, a.worked_hours, a.status AS attendance_status, " +
        "a.additional_notes, a.labor_cost FROM shifts s " +
        "LEFT JOIN attendance a ON a.shift_id = s.id AND a.organization_id = s.organization_id " +
        "WHERE s.employee_id = $1 AND s.organization_id = $2 " +
        "AND s.start_time >= $3::date AND s.start_time < $4::date ORDER BY s.start_time",
        [employeeId, employee.organization_id, bounds.start, bounds.end],
      ),
      db.query(
        "SELECT id, attendance_date, clock_in_at, clock_out_at, break_minutes, worked_hours, status, additional_notes, labor_cost " +
        "FROM manual_attendance WHERE employee_id = $1 AND organization_id = $2 " +
        "AND attendance_date >= $3::date AND attendance_date < $4::date ORDER BY attendance_date",
        [employeeId, employee.organization_id, bounds.start, bounds.end],
      ),
      db.query(
        "SELECT hourly_rate FROM monthly_employee_rates WHERE employee_id = $1 AND month = $2::date",
        [employeeId, bounds.start],
      ),
    ]);

    return res.json({
      success: true,
      employee,
      month: req.query.month,
      hourly_rate: rateResult.rows[0]?.hourly_rate ?? null,
      shifts: shiftResult.rows,
      manual_attendance: manualResult.rows,
    });
  } catch (error) {
    console.error("Monthly timesheet fetch failed:", error);
    return res.status(500).json({ error: "Unable to load this monthly timesheet." });
  }
};

export const saveMonthlyEmployeeRate = async (req, res) => {
  const { employeeId, month } = req.params;
  const rate = req.body?.hourly_rate;
  const bounds = monthBounds(month);
  if (!bounds) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  if (rate === null || rate === "" || !Number.isFinite(Number(rate)) || Number(rate) < 0) {
    return res.status(400).json({ error: "Enter a valid non-negative hourly rate." });
  }
  try {
    const employeeResult = await db.query("SELECT id, organization_id FROM users WHERE id = $1", [employeeId]);
    if (!employeeResult.rows.length) return res.status(404).json({ error: "Employee not found." });
    const employee = employeeResult.rows[0];
    if (!canManage(req.user, employee.organization_id)) {
      return res.status(403).json({ error: "You cannot edit this employee's hourly rate." });
    }
    const locked = await db.query("SELECT id FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = $2::date", [employeeId, bounds.start]);
    if (locked.rows.length) return res.status(409).json({ error: "This payroll month is approved; the hourly rate is locked." });
    const saved = await db.query(
      "INSERT INTO monthly_employee_rates (organization_id, employee_id, month, hourly_rate, updated_by) " +
      "VALUES ($1, $2, $3::date, $4, $5) " +
      "ON CONFLICT (employee_id, month) DO UPDATE SET hourly_rate = EXCLUDED.hourly_rate, " +
      "updated_by = EXCLUDED.updated_by, updated_at = NOW() RETURNING hourly_rate",
      [employee.organization_id, employeeId, bounds.start, Number(rate), req.user.id],
    );
    return res.json({ success: true, hourly_rate: Number(saved.rows[0].hourly_rate) });
  } catch (error) {
    console.error("Monthly rate save failed:", error);
    return res.status(500).json({ error: "Unable to save this month's hourly rate." });
  }
};

export const saveManualAttendance = async (req, res) => {
  const { employeeId, date } = req.params;
  const { clock_in_at = null, clock_out_at = null, break_minutes = 0, status = "pending", additional_notes = null, labor_cost } = req.body || {};
  const breakMinutes = Number(break_minutes);
  const parsedDate = new Date(String(date) + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date) {
    return res.status(400).json({ error: "Date must be a valid date in YYYY-MM-DD format." });
  }
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0) {
    return res.status(400).json({ error: "Break minutes must be a non-negative whole number." });
  }
  if (clock_in_at && Number.isNaN(new Date(clock_in_at).getTime())) return res.status(400).json({ error: "Clock-in time is invalid." });
  if (clock_out_at && Number.isNaN(new Date(clock_out_at).getTime())) return res.status(400).json({ error: "Clock-out time is invalid." });
  if (clock_out_at && !clock_in_at) return res.status(400).json({ error: "Clock-in is required when clock-out is provided." });
  if (clock_in_at && clock_out_at && new Date(clock_out_at) <= new Date(clock_in_at)) {
    return res.status(400).json({ error: "Clock-out must be after clock-in." });
  }
  if (labor_cost !== undefined && labor_cost !== null && labor_cost !== "" &&
      (!Number.isFinite(Number(labor_cost)) || Number(labor_cost) < 0)) {
    return res.status(400).json({ error: "Labor cost must be a non-negative number." });
  }
  if (!["pending", "approved", "rejected", "absent"].includes(status)) {
    return res.status(400).json({ error: "Invalid attendance status." });
  }
  try {
    const employeeResult = await db.query("SELECT id, organization_id FROM users WHERE id = $1", [employeeId]);
    if (!employeeResult.rows.length) return res.status(404).json({ error: "Employee not found." });
    const employee = employeeResult.rows[0];
    if (!canManage(req.user, employee.organization_id)) {
      return res.status(403).json({ error: "You cannot edit this employee's attendance." });
    }
    const locked = await db.query("SELECT id FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = date_trunc('month', $2::date)::date", [employeeId, date]);
    if (locked.rows.length) return res.status(409).json({ error: "This payroll month is approved; attendance is locked." });
    const workedHours = clock_in_at && clock_out_at
      ? Math.max(0, Number(((new Date(clock_out_at) - new Date(clock_in_at) - breakMinutes * 60000) / 3600000).toFixed(2)))
      : null;
    const rateResult = await db.query(
      "SELECT hourly_rate FROM monthly_employee_rates WHERE employee_id = $1 AND month = date_trunc('month', $2::date)::date",
      [employeeId, date],
    );
    const calculatedLaborCost = workedHours !== null && rateResult.rows[0]?.hourly_rate != null
      ? Number((workedHours * Number(rateResult.rows[0].hourly_rate)).toFixed(2))
      : null;
    const nextLaborCost = labor_cost === undefined || labor_cost === null || labor_cost === ""
      ? calculatedLaborCost
      : Number(labor_cost);
    const saved = await db.query(
      "INSERT INTO manual_attendance (organization_id, employee_id, attendance_date, clock_in_at, clock_out_at, " +
      "break_minutes, worked_hours, status, additional_notes, labor_cost, created_by, updated_at) " +
      "VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10, $11, NOW()) " +
      "ON CONFLICT (employee_id, attendance_date) DO UPDATE SET clock_in_at = EXCLUDED.clock_in_at, " +
      "clock_out_at = EXCLUDED.clock_out_at, break_minutes = EXCLUDED.break_minutes, worked_hours = EXCLUDED.worked_hours, " +
      "status = EXCLUDED.status, additional_notes = EXCLUDED.additional_notes, labor_cost = EXCLUDED.labor_cost, " +
      "updated_by = EXCLUDED.created_by, updated_at = NOW() " +
      "RETURNING *",
      [employee.organization_id, employeeId, date, clock_in_at, clock_out_at, breakMinutes, workedHours, status, additional_notes, nextLaborCost, req.user.id],
    );
    return res.json({ success: true, data: saved.rows[0] });
  } catch (error) {
    console.error("Manual attendance save failed:", error);
    return res.status(500).json({ error: "Unable to save manual attendance." });
  }
};
