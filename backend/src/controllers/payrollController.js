import db from "../config/database.js";

const monthStart = (value) => {
  if (!/^\d{4}-\d{2}$/.test(String(value || ""))) return null;
  const [year, month] = String(value).split("-").map(Number);
  if (month < 1 || month > 12) return null;
  return { date: `${value}-01`, year, month, key: value };
};
const canAccess = (user, organizationId) =>
  user?.role === "developer" ||
  (["admin", "manager"].includes(user?.role) && user.organizationId === organizationId);
const taxYearFor = (year, month) => month >= 7 ? `${year}-${String(year + 1).slice(-2)}` : `${year - 1}-${String(year).slice(-2)}`;
const monthsRemaining = (month) => month >= 7 ? 19 - month : 7 - month;
const money = (value) => Number(Number(value || 0).toFixed(2));

async function loadPayrollPreview(queryable, employeeId, monthInfo) {
  const employeeResult = await queryable.query(
    "SELECT id, full_name, email, organization_id, hourly_rate FROM users WHERE id = $1 AND role IN ('staff', 'manager', 'admin')",
    [employeeId],
  );
  if (!employeeResult.rows.length) return { error: "Employee not found." };
  const employee = employeeResult.rows[0];
  const [rateResult, shiftResult, manualResult, bonusResult, adjustmentResult, ytdResult, slabsResult] = await Promise.all([
    queryable.query("SELECT hourly_rate FROM monthly_employee_rates WHERE employee_id = $1 AND month = $2::date", [employeeId, monthInfo.date]),
    queryable.query(
      "SELECT s.id, s.name AS shift_name, s.start_time, s.end_time, a.clock_in_at, a.clock_out_at, a.break_minutes, a.worked_hours, a.status AS attendance_status, a.additional_notes, a.labor_cost " +
      "FROM shifts s LEFT JOIN attendance a ON a.shift_id = s.id AND a.organization_id = s.organization_id " +
      "WHERE s.employee_id = $1 AND s.organization_id = $2 AND s.start_time >= $3::date AND s.start_time < ($3::date + INTERVAL '1 month') " +
      "AND LOWER(COALESCE(s.status::text, '')) NOT IN ('cancelled', 'no-show', 'no_show') ORDER BY s.start_time",
      [employeeId, employee.organization_id, monthInfo.date],
    ),
    queryable.query(
      "SELECT id, attendance_date, clock_in_at, clock_out_at, break_minutes, worked_hours, status, labor_cost, additional_notes " +
      "FROM manual_attendance WHERE employee_id = $1 AND organization_id = $2 AND attendance_date >= $3::date AND attendance_date < ($3::date + INTERVAL '1 month') ORDER BY attendance_date",
      [employeeId, employee.organization_id, monthInfo.date],
    ),
    queryable.query(
      "SELECT id, bonus_id, bonus_name_snapshot AS name, amount_snapshot AS amount, is_taxable_snapshot AS is_taxable " +
      "FROM monthly_payroll_bonus_selections WHERE employee_id = $1 AND month = $2::date ORDER BY created_at",
      [employeeId, monthInfo.date],
    ),
    queryable.query(
      "SELECT id, adjustment_type, category, amount, reason, notes, is_taxable FROM monthly_payroll_adjustments WHERE employee_id = $1 AND month = $2::date ORDER BY created_at",
      [employeeId, monthInfo.date],
    ),
    queryable.query(
      "SELECT COALESCE(SUM(taxable_salary), 0) AS taxable_ytd, COALESCE(SUM(income_tax), 0) AS tax_paid_ytd " +
      "FROM employee_monthly_payrolls WHERE employee_id = $1 AND tax_year = $2 AND month < $3::date",
      [employeeId, taxYearFor(monthInfo.year, monthInfo.month), monthInfo.date],
    ),
    queryable.query(
      "SELECT annual_lower_limit, annual_upper_limit, base_tax, marginal_rate FROM global_tax_slabs WHERE tax_year = $1 ORDER BY annual_lower_limit",
      [taxYearFor(monthInfo.year, monthInfo.month)],
    ),
  ]);

  const hourlyRate = Number(rateResult.rows[0]?.hourly_rate ?? employee.hourly_rate ?? 0);
  const shifts = shiftResult.rows;
  const manual = manualResult.rows;
  const incompleteShifts = shifts.filter((row) => !["absent", "rejected"].includes(row.attendance_status) && (!row.clock_in_at || !row.clock_out_at));
  const incompleteManual = manual.filter((row) => !["absent", "rejected"].includes(row.status) && row.clock_in_at && !row.clock_out_at);
  const rejectedShifts = shifts.filter((row) => row.attendance_status === "rejected");
  const rejectedManual = manual.filter((row) => row.status === "rejected");
  const completedShifts = shifts.filter((row) => !["absent", "rejected"].includes(row.attendance_status) && row.clock_in_at && row.clock_out_at);
  const completedManual = manual.filter((row) => !["absent", "rejected"].includes(row.status) && row.clock_in_at && row.clock_out_at);
  const hoursFor = (row) => row.worked_hours != null ? Number(row.worked_hours) :
    Math.max(0, (new Date(row.clock_out_at) - new Date(row.clock_in_at) - Number(row.break_minutes || 0) * 60000) / 3600000);
  const shiftHours = completedShifts.reduce((sum, row) => sum + hoursFor(row), 0);
  const manualHours = completedManual.reduce((sum, row) => sum + hoursFor(row), 0);
  const hoursWorked = money(shiftHours + manualHours);
  const attendanceRecords = [
    ...shifts.map((row) => ({
      id: `shift-${row.id}`,
      date: row.start_time,
      type: "Shift",
      label: row.shift_name || "Scheduled shift",
      clock_in_at: row.clock_in_at,
      clock_out_at: row.clock_out_at,
      worked_hours: row.clock_in_at && row.clock_out_at ? money(hoursFor(row)) : null,
      status: row.attendance_status || "not recorded",
      notes: row.additional_notes || "",
    })),
    ...manual.map((row) => ({
      id: `manual-${row.id}`,
      date: row.attendance_date,
      type: "Manual",
      label: "Manual attendance",
      clock_in_at: row.clock_in_at,
      clock_out_at: row.clock_out_at,
      worked_hours: row.clock_in_at && row.clock_out_at ? money(hoursFor(row)) : null,
      status: row.status || "not recorded",
      notes: row.additional_notes || "",
    })),
  ].sort((a, b) => new Date(a.date) - new Date(b.date));
  const currentMonthWages = money(hoursWorked * hourlyRate);

  const bonuses = bonusResult.rows.map((row) => ({ ...row, amount: Number(row.amount), is_taxable: Boolean(row.is_taxable) }));
  const adjustments = adjustmentResult.rows.map((row) => ({ ...row, amount: Number(row.amount), is_taxable: Boolean(row.is_taxable) }));
  const bonusTotal = money(bonuses.reduce((sum, row) => sum + row.amount, 0));
  const taxableBonuses = money(bonuses.filter((row) => row.is_taxable).reduce((sum, row) => sum + row.amount, 0));
  const additions = adjustments.filter((row) => row.adjustment_type === "addition");
  const deductions = adjustments.filter((row) => ["deduction", "dock"].includes(row.adjustment_type));
  const additionsTotal = money(additions.reduce((sum, row) => sum + row.amount, 0));
  const taxableAdditions = money(additions.filter((row) => row.is_taxable).reduce((sum, row) => sum + row.amount, 0));
  const deductionsTotal = money(deductions.reduce((sum, row) => sum + row.amount, 0));
  const grossEarnings = money(currentMonthWages + bonusTotal + additionsTotal);
  const taxableSalary = money(currentMonthWages + taxableBonuses + taxableAdditions);
  const taxableYtd = money(ytdResult.rows[0]?.taxable_ytd || 0);
  const taxPaidYtd = money(ytdResult.rows[0]?.tax_paid_ytd || 0);
  const monthsLeft = monthsRemaining(monthInfo.month);
  const projectedAnnualTaxable = money(taxableYtd + taxableSalary * monthsLeft);
  const slabs = slabsResult.rows;
  let annualTaxEstimate = 0;
  if (slabs.length) {
    const slab = [...slabs].reverse().find((item) => projectedAnnualTaxable >= Number(item.annual_lower_limit)) || slabs[0];
    annualTaxEstimate = money(Number(slab.base_tax) + Math.max(0, projectedAnnualTaxable - Number(slab.annual_lower_limit)) * Number(slab.marginal_rate));
  }
  const remainingTaxLiability = Math.max(0, annualTaxEstimate - taxPaidYtd);
  const incomeTax = money(monthsLeft > 0 ? remainingTaxLiability / monthsLeft : remainingTaxLiability);
  const finalTakeHome = money(grossEarnings - deductionsTotal - incomeTax);
  const issues = [];
  if (incompleteShifts.length) issues.push(`${incompleteShifts.length} scheduled shift(s) are missing clock-in or clock-out.`);
  if (incompleteManual.length) issues.push(`${incompleteManual.length} manual attendance record(s) have no clock-out.`);
  if (rejectedShifts.length || rejectedManual.length) issues.push(`${rejectedShifts.length + rejectedManual.length} attendance record(s) are rejected and must be reviewed before approval.`);
  if (!slabs.length) issues.push(`No tax slabs are configured for ${taxYearFor(monthInfo.year, monthInfo.month)}.`);
  if (finalTakeHome < 0) issues.push("Deductions and tax exceed the total amount due; review the calculation before approval.");
  if (Number(employee.hourly_rate ?? 0) === 0 && !rateResult.rows[0]?.hourly_rate && hoursWorked > 0) issues.push("No hourly rate is configured for this employee.");
  return {
    employee,
    month: monthInfo.key,
    tax_year: taxYearFor(monthInfo.year, monthInfo.month),
    hours_worked: hoursWorked,
    hourly_rate: hourlyRate,
    current_month_wages: currentMonthWages,
    bonuses,
    bonuses_total: bonusTotal,
    taxable_bonuses: taxableBonuses,
    adjustments,
    additions_total: additionsTotal,
    taxable_additions: taxableAdditions,
    deductions_total: deductionsTotal,
    gross_earnings: grossEarnings,
    taxable_salary: taxableSalary,
    taxable_ytd: taxableYtd,
    projected_annual_taxable: projectedAnnualTaxable,
    annual_tax_estimate: annualTaxEstimate,
    tax_paid_ytd: taxPaidYtd,
    income_tax: incomeTax,
    final_take_home: finalTakeHome,
    completed_shifts: completedShifts.length,
    completed_manual_records: completedManual.length,
    attendance_records: attendanceRecords,
    incomplete_shifts: incompleteShifts.length,
    incomplete_manual_records: incompleteManual.length,
    approval_blockers: issues,
    can_approve: issues.length === 0,
  };
}


const buildPayrollSnapshot = (preview) => ({
  employee: preview.employee,
  month: preview.month,
  tax_year: preview.tax_year,
  hours_worked: preview.hours_worked,
  completed_shifts: preview.completed_shifts,
  completed_manual_records: preview.completed_manual_records,
  attendance_records: preview.attendance_records,
  hourly_rate: preview.hourly_rate,
  current_month_wages: preview.current_month_wages,
  bonuses: preview.bonuses,
  bonuses_total: preview.bonuses_total,
  taxable_bonuses: preview.taxable_bonuses,
  adjustments: preview.adjustments,
  additions_total: preview.additions_total,
  taxable_additions: preview.taxable_additions,
  deductions_total: preview.deductions_total,
  gross_earnings: preview.gross_earnings,
  taxable_salary: preview.taxable_salary,
  taxable_ytd: preview.taxable_ytd,
  projected_annual_taxable: preview.projected_annual_taxable,
  annual_tax_estimate: preview.annual_tax_estimate,
  tax_paid_ytd: preview.tax_paid_ytd,
  income_tax: preview.income_tax,
  final_take_home: preview.final_take_home,
});

async function syncApprovedPayrollSnapshot(queryable, employeeId, monthInfo) {
  const existing = await queryable.query(
    "SELECT id FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = $2::date FOR UPDATE",
    [employeeId, monthInfo.date],
  );
  if (!existing.rows.length) return null;

  const preview = await loadPayrollPreview(queryable, employeeId, monthInfo);
  if (preview.error) throw new Error(preview.error);
  const snapshot = buildPayrollSnapshot(preview);
  await queryable.query(
    "UPDATE employee_monthly_payrolls SET tax_year = $3, hours_worked = $4, hourly_rate_snapshot = $5, " +
    "current_month_wages = $6, bonuses_total = $7, additions_total = $8, deductions_total = $9, " +
    "gross_earnings = $10, taxable_salary = $11, annual_tax_estimate = $12, tax_deducted_ytd = $13, " +
    "income_tax = $14, final_take_home = $15, snapshot = $16::jsonb " +
    "WHERE employee_id = $1 AND month = $2::date",
    [
      employeeId, monthInfo.date, preview.tax_year, preview.hours_worked,
      preview.hourly_rate, preview.current_month_wages, preview.bonuses_total,
      preview.additions_total, preview.deductions_total, preview.gross_earnings,
      preview.taxable_salary, preview.annual_tax_estimate, preview.tax_paid_ytd,
      preview.income_tax, preview.final_take_home, JSON.stringify(snapshot),
    ],
  );
  return preview;
}

export const getPayrollEmployees = async (req, res) => {
  const month = monthStart(req.query.month);
  const organizationId = req.user.role === "developer" ? req.query.organization_id : req.user.organizationId;
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  if (!organizationId || !canAccess(req.user, organizationId)) return res.status(403).json({ error: "Choose a company you can access." });
  try {
    const result = await db.query(
      "SELECT id, full_name, email, hourly_rate FROM users " +
      "WHERE organization_id = $1::uuid AND role IN ('staff', 'manager', 'admin') ORDER BY full_name",
      [organizationId],
    );
    return res.json({ success: true, employees: result.rows });
  } catch (error) {
    console.error("Payroll employee list failed:", error);
    return res.status(500).json({ error: "Unable to load payroll employees." });
  }
};

export const getEmployeePayrollPreview = async (req, res) => {
  const month = monthStart(req.params.month);
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  try {
    const preview = await loadPayrollPreview(db, req.params.employeeId, month);
    if (preview.error) return res.status(404).json({ error: preview.error });
    if (!canAccess(req.user, preview.employee.organization_id)) return res.status(403).json({ error: "You cannot access this employee's payroll." });
    const saved = await db.query(
      "SELECT id, final_take_home, approved_at, snapshot FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = $2::date",
      [req.params.employeeId, month.date],
    );
    return res.json({ success: true, preview, payroll: saved.rows[0] || null });
  } catch (error) {
    console.error("Payroll preview failed:", error);
    return res.status(500).json({ error: "Unable to calculate this employee's payroll." });
  }
};

export const savePayrollAdjustment = async (req, res) => {
  const month = monthStart(req.params.month);
  const { adjustment_type, category, amount, reason, notes = null, is_taxable } = req.body || {};
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  if (!["addition", "deduction", "dock"].includes(adjustment_type) || !String(category || "").trim() ||
      !String(reason || "").trim() || amount === "" || amount === null || amount === undefined ||
      !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    return res.status(400).json({ error: "Select an adjustment type and enter a category, positive amount and reason." });
  }
  try {
    const employee = await db.query("SELECT id, organization_id FROM users WHERE id = $1 AND role IN ('staff', 'manager', 'admin')", [req.params.employeeId]);
    if (!employee.rows.length) return res.status(404).json({ error: "Employee not found." });
    const organizationId = employee.rows[0].organization_id;
    if (!canAccess(req.user, organizationId)) return res.status(403).json({ error: "You cannot edit this employee's payroll." });
    const saved = await db.transaction(async (client) => {
      await client.query(
        "SELECT id FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = $2::date FOR UPDATE",
        [req.params.employeeId, month.date],
      );
      const inserted = await client.query(
        "INSERT INTO monthly_payroll_adjustments (organization_id, employee_id, month, adjustment_type, category, amount, reason, notes, is_taxable, created_by) " +
        "VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10) RETURNING *",
        [organizationId, req.params.employeeId, month.date, adjustment_type, category.trim(), Number(amount), reason.trim(), notes, adjustment_type === "addition" && (is_taxable === undefined ? true : is_taxable === true), req.user.id],
      );
      await syncApprovedPayrollSnapshot(client, req.params.employeeId, month);
      return inserted.rows[0];
    });
    return res.status(201).json({ success: true, data: saved });
  } catch (error) {
    console.error("Payroll adjustment save failed:", error);
    return res.status(error.status || 500).json({ error: error.message || "Unable to save this payroll adjustment." });
  }
};

export const deletePayrollAdjustment = async (req, res) => {
  try {
    const deleted = await db.transaction(async (client) => {
      const result = await client.query(
        "DELETE FROM monthly_payroll_adjustments a USING users u WHERE a.id = $1::uuid AND a.employee_id = u.id AND ($2::boolean OR u.organization_id = $3::uuid) RETURNING a.employee_id, a.month",
        [req.params.adjustmentId, req.user.role === "developer", req.user.organizationId || null],
      );
      if (!result.rows.length) return null;
      const row = result.rows[0];
      const month = monthStart(String(row.month).slice(0, 7));
      if (month) await syncApprovedPayrollSnapshot(client, row.employee_id, month);
      return row;
    });
    if (!deleted) return res.status(404).json({ error: "Adjustment not found or outside your company." });
    return res.json({ success: true });
  } catch (error) {
    console.error("Payroll adjustment delete failed:", error);
    return res.status(500).json({ error: "Unable to delete this adjustment." });
  }
};

export const updatePayrollAdjustment = async (req, res) => {
  const { adjustment_type, category, amount, reason, notes = null, is_taxable } = req.body || {};
  if (!["addition", "deduction", "dock"].includes(adjustment_type) ||
      !String(category || "").trim() || !String(reason || "").trim() ||
      amount === "" || amount === null || amount === undefined ||
      !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    return res.status(400).json({ error: "Select an adjustment type and enter a category, positive amount and reason." });
  }
  try {
    const saved = await db.transaction(async (client) => {
      const existing = await client.query(
        "SELECT a.id, a.employee_id, a.month, u.organization_id FROM monthly_payroll_adjustments a " +
        "JOIN users u ON u.id = a.employee_id WHERE a.id = $1::uuid FOR UPDATE OF a",
        [req.params.adjustmentId],
      );
      if (!existing.rows.length) {
        const error = new Error("Adjustment not found."); error.status = 404; throw error;
      }
      const row = existing.rows[0];
      if (!canAccess(req.user, row.organization_id)) {
        const error = new Error("You cannot edit this employee's payroll."); error.status = 403; throw error;
      }
      const updated = await client.query(
        "UPDATE monthly_payroll_adjustments SET adjustment_type = $1, category = $2, amount = $3, reason = $4, notes = $5, is_taxable = $6, updated_at = NOW() " +
        "WHERE id = $7::uuid RETURNING *",
        [adjustment_type, category.trim(), Number(amount), reason.trim(), notes, adjustment_type === "addition" && (is_taxable === undefined ? true : is_taxable === true), req.params.adjustmentId],
      );
      const month = monthStart(String(row.month).slice(0, 7));
      if (month) await syncApprovedPayrollSnapshot(client, row.employee_id, month);
      return updated.rows[0];
    });
    return res.json({ success: true, data: saved });
  } catch (error) {
    console.error("Payroll adjustment update failed:", error);
    return res.status(error.status || 500).json({ error: error.message || "Unable to update this payroll adjustment." });
  }
};

export const savePayrollBonuses = async (req, res) => {
  const month = monthStart(req.params.month);
  const bonusIds = Array.isArray(req.body?.bonus_ids)
    ? [...new Set(req.body.bonus_ids.map(String))]
    : [];
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  if (bonusIds.some((id) => !uuidPattern.test(id))) return res.status(400).json({ error: "One or more selected bonus IDs are invalid." });
  try {
    const employee = await db.query(
      "SELECT id, organization_id FROM users WHERE id = $1 AND role IN ('staff', 'manager', 'admin')",
      [req.params.employeeId],
    );
    if (!employee.rows.length) return res.status(404).json({ error: "Employee not found." });
    const organizationId = employee.rows[0].organization_id;
    if (!canAccess(req.user, organizationId)) return res.status(403).json({ error: "You cannot edit this employee's payroll." });

    const selectedCount = await db.transaction(async (client) => {
      await client.query(
        "SELECT id FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = $2::date FOR UPDATE",
        [req.params.employeeId, month.date],
      );
      const existing = await client.query(
        "SELECT bonus_id FROM monthly_payroll_bonus_selections WHERE employee_id = $1 AND month = $2::date FOR UPDATE",
        [req.params.employeeId, month.date],
      );
      const existingIds = existing.rows.map((row) => String(row.bonus_id));
      const requested = new Set(bonusIds);
      const idsToRemove = existingIds.filter((id) => !requested.has(id));
      const idsToAdd = bonusIds.filter((id) => !existingIds.includes(id));

      if (idsToRemove.length) {
        await client.query(
          "DELETE FROM monthly_payroll_bonus_selections WHERE employee_id = $1 AND month = $2::date AND bonus_id = ANY($3::uuid[])",
          [req.params.employeeId, month.date, idsToRemove],
        );
      }
      const bonuses = idsToAdd.length
        ? await client.query(
            "SELECT id, name, amount, is_taxable FROM global_bonus_catalog WHERE id = ANY($1::uuid[]) AND is_active = TRUE",
            [idsToAdd],
          )
        : { rows: [] };
      if (bonuses.rows.length !== idsToAdd.length) {
        const error = new Error("One or more selected bonuses are unavailable.");
        error.status = 400;
        throw error;
      }
      for (const bonus of bonuses.rows) {
        await client.query(
          "INSERT INTO monthly_payroll_bonus_selections (organization_id, employee_id, month, bonus_id, bonus_name_snapshot, amount_snapshot, is_taxable_snapshot, created_by) VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8)",
          [organizationId, req.params.employeeId, month.date, bonus.id, bonus.name, bonus.amount, bonus.is_taxable, req.user.id],
        );
      }
      await syncApprovedPayrollSnapshot(client, req.params.employeeId, month);
      return bonusIds.length;
    });
    return res.json({ success: true, selected: selectedCount });
  } catch (error) {
    console.error("Payroll bonus selection failed:", error);
    return res.status(error.status || 500).json({ error: error.message || "Unable to save bonus selections." });
  }
};

export const updatePayrollBonusSelection = async (req, res) => {
  const month = monthStart(req.params.month);
  const amount = Number(req.body?.amount);
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  if (req.body?.amount === "" || req.body?.amount === null || req.body?.amount === undefined ||
      !Number.isFinite(amount) || amount < 0) {
    return res.status(400).json({ error: "Enter a valid non-negative bonus amount." });
  }
  try {
    const updated = await db.transaction(async (client) => {
      const employee = await client.query(
        "SELECT id, organization_id FROM users WHERE id = $1 AND role IN ('staff', 'manager', 'admin')",
        [req.params.employeeId],
      );
      if (!employee.rows.length) {
        const error = new Error("Employee not found."); error.status = 404; throw error;
      }
      if (!canAccess(req.user, employee.rows[0].organization_id)) {
        const error = new Error("You cannot edit this employee's payroll."); error.status = 403; throw error;
      }
      await client.query(
        "SELECT id FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = $2::date FOR UPDATE",
        [req.params.employeeId, month.date],
      );
      const result = await client.query(
        "UPDATE monthly_payroll_bonus_selections SET amount_snapshot = $1 WHERE id = $2::uuid AND employee_id = $3 AND month = $4::date RETURNING id, bonus_id, amount_snapshot",
        [amount, req.params.selectionId, req.params.employeeId, month.date],
      );
      if (!result.rows.length) {
        const error = new Error("Selected bonus not found for this employee and month."); error.status = 404; throw error;
      }
      await syncApprovedPayrollSnapshot(client, req.params.employeeId, month);
      return result.rows[0];
    });
    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Payroll bonus amount update failed:", error);
    return res.status(error.status || 500).json({ error: error.message || "Unable to update this employee's bonus." });
  }
};

export const deletePayrollBonusSelection = async (req, res) => {
  const month = monthStart(req.params.month);
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  try {
    await db.transaction(async (client) => {
      const employee = await client.query(
        "SELECT id, organization_id FROM users WHERE id = $1 AND role IN ('staff', 'manager', 'admin')",
        [req.params.employeeId],
      );
      if (!employee.rows.length) {
        const error = new Error("Employee not found."); error.status = 404; throw error;
      }
      if (!canAccess(req.user, employee.rows[0].organization_id)) {
        const error = new Error("You cannot edit this employee's payroll."); error.status = 403; throw error;
      }
      await client.query(
        "SELECT id FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = $2::date FOR UPDATE",
        [req.params.employeeId, month.date],
      );
      const result = await client.query(
        "DELETE FROM monthly_payroll_bonus_selections WHERE id = $1::uuid AND employee_id = $2 AND month = $3::date RETURNING id",
        [req.params.selectionId, req.params.employeeId, month.date],
      );
      if (!result.rows.length) {
        const error = new Error("Selected bonus not found for this employee and month."); error.status = 404; throw error;
      }
      await syncApprovedPayrollSnapshot(client, req.params.employeeId, month);
    });
    return res.json({ success: true });
  } catch (error) {
    console.error("Payroll bonus removal failed:", error);
    return res.status(error.status || 500).json({ error: error.message || "Unable to remove this employee's bonus." });
  }
};

export const savePayrollHourlyRate = async (req, res) => {
  const month = monthStart(req.params.month);
  const rate = req.body?.hourly_rate;
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  if (rate === null || rate === "" || rate === undefined || !Number.isFinite(Number(rate)) || Number(rate) < 0) {
    return res.status(400).json({ error: "Enter a valid non-negative hourly wage." });
  }
  try {
    const saved = await db.transaction(async (client) => {
      const employee = await client.query(
        "SELECT id, organization_id FROM users WHERE id = $1 AND role IN ('staff', 'manager', 'admin')",
        [req.params.employeeId],
      );
      if (!employee.rows.length) {
        const error = new Error("Employee not found."); error.status = 404; throw error;
      }
      const organizationId = employee.rows[0].organization_id;
      if (!canAccess(req.user, organizationId)) {
        const error = new Error("You cannot edit this employee's payroll."); error.status = 403; throw error;
      }
      await client.query(
        "SELECT id FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = $2::date FOR UPDATE",
        [req.params.employeeId, month.date],
      );
      const result = await client.query(
        "INSERT INTO monthly_employee_rates (organization_id, employee_id, month, hourly_rate, updated_by) " +
        "VALUES ($1, $2, $3::date, $4, $5) " +
        "ON CONFLICT (employee_id, month) DO UPDATE SET hourly_rate = EXCLUDED.hourly_rate, " +
        "updated_by = EXCLUDED.updated_by, updated_at = NOW() RETURNING hourly_rate",
        [organizationId, req.params.employeeId, month.date, Number(rate), req.user.id],
      );
      await syncApprovedPayrollSnapshot(client, req.params.employeeId, month);
      return Number(result.rows[0].hourly_rate);
    });
    return res.json({ success: true, hourly_rate: saved });
  } catch (error) {
    console.error("Payroll hourly rate save failed:", error);
    return res.status(error.status || 500).json({ error: error.message || "Unable to save this month's hourly wage." });
  }
};

export const approveEmployeePayroll = async (req, res) => {
  const month = monthStart(req.params.month);
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  const now = new Date();
  const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  if (month.key >= currentKey) return res.status(409).json({ error: "Payroll can only be approved after the selected month has ended." });
  try {
    const payroll = await db.transaction(async (client) => {
      await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [req.params.employeeId]);
      const preview = await loadPayrollPreview(client, req.params.employeeId, month);
      if (preview.error) {
        const error = new Error(preview.error); error.status = 404; throw error;
      }
      if (!canAccess(req.user, preview.employee.organization_id)) {
        const error = new Error("You cannot approve this employee's payroll."); error.status = 403; throw error;
      }
      const existing = await client.query("SELECT id FROM employee_monthly_payrolls WHERE employee_id = $1 AND month = $2::date FOR UPDATE", [req.params.employeeId, month.date]);
      if (existing.rows.length) {
        const error = new Error("This month's payroll has already been approved and is locked."); error.status = 409; throw error;
      }
      if (!preview.can_approve) {
        const error = new Error(preview.approval_blockers.join(" ")); error.status = 409; throw error;
      }
      await client.query(
        "UPDATE attendance a SET status = 'approved', updated_at = NOW() FROM shifts s WHERE a.shift_id = s.id AND a.organization_id = s.organization_id AND s.employee_id = $1 AND s.organization_id = $2 AND s.start_time >= $3::date AND s.start_time < ($3::date + INTERVAL '1 month') AND a.clock_in_at IS NOT NULL AND a.clock_out_at IS NOT NULL AND a.status NOT IN ('approved', 'absent', 'rejected')",
        [req.params.employeeId, preview.employee.organization_id, month.date],
      );
      await client.query(
        "UPDATE manual_attendance SET status = 'approved', updated_at = NOW() WHERE employee_id = $1 AND organization_id = $2 AND attendance_date >= $3::date AND attendance_date < ($3::date + INTERVAL '1 month') AND clock_in_at IS NOT NULL AND clock_out_at IS NOT NULL AND status NOT IN ('approved', 'absent', 'rejected')",
        [req.params.employeeId, preview.employee.organization_id, month.date],
      );
      const snapshot = buildPayrollSnapshot(preview);
      const saved = await client.query(
        "INSERT INTO employee_monthly_payrolls (organization_id, employee_id, month, tax_year, hours_worked, hourly_rate_snapshot, current_month_wages, bonuses_total, additions_total, deductions_total, gross_earnings, taxable_salary, annual_tax_estimate, tax_deducted_ytd, income_tax, final_take_home, snapshot, approved_by) " +
        "VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb, $18) RETURNING *",
        [preview.employee.organization_id, req.params.employeeId, month.date, preview.tax_year, preview.hours_worked, preview.hourly_rate, preview.current_month_wages, preview.bonuses_total, preview.additions_total, preview.deductions_total, preview.gross_earnings, preview.taxable_salary, preview.annual_tax_estimate, preview.tax_paid_ytd, preview.income_tax, preview.final_take_home, JSON.stringify(snapshot), req.user.id],
      );
      return saved.rows[0];
    });
    return res.status(201).json({ success: true, payroll });
  } catch (error) {
    console.error("Employee payroll approval failed:", error);
    return res.status(error.status || 500).json({ error: error.message || "Unable to approve this payroll." });
  }
};
