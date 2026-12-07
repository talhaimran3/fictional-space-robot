import db from "../config/database.js";

const validMonth = (value) => {
  if (!/^\d{4}-\d{2}$/.test(String(value || ""))) return null;
  const [year, month] = value.split("-").map(Number);
  if (month < 1 || month > 12) return null;
  return `${value}-01`;
};

const getOrganizationId = (req, requestedId) => {
  if (req.user?.role === "developer") return requestedId || null;
  return req.user?.organizationId || null;
};

const canAccessOrganization = (req, organizationId) =>
  Boolean(organizationId) &&
  (req.user?.role === "developer" || req.user?.organizationId === organizationId);

const amountIsValid = (value, allowZero = true) =>
  value !== "" && value !== null && value !== undefined &&
  Number.isFinite(Number(value)) && (allowZero ? Number(value) >= 0 : Number(value) > 0);

export const getBudgetPerformanceCompanies = async (req, res) => {
  try {
    const isDeveloper = req.user?.role === "developer";
    const result = isDeveloper
      ? await db.query("SELECT id, name FROM organizations WHERE status = 'active' ORDER BY name")
      : await db.query("SELECT id, name FROM organizations WHERE id = $1::uuid AND status = 'active'", [req.user.organizationId]);
    return res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("Budget company list failed:", error);
    return res.status(500).json({ error: "Unable to load companies." });
  }
};

export const getBudgetPerformanceSummary = async (req, res) => {
  const month = validMonth(req.query.month);
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  const organizationId = getOrganizationId(req, req.query.organization_id);
  if (!organizationId) return res.status(400).json({ error: "Choose a company." });
  if (!canAccessOrganization(req, organizationId)) return res.status(403).json({ error: "You cannot access this company's financial records." });

  try {
    const [organization, budget, income, expenses, labor, manualLabor, payrollLabor, workforce, payroll] = await Promise.all([
      db.query("SELECT id, name FROM organizations WHERE id = $1::uuid", [organizationId]),
      db.query("SELECT budget_amount FROM monthly_company_budgets WHERE organization_id = $1::uuid AND month = $2::date", [organizationId, month]),
      db.query("SELECT income_amount FROM monthly_company_income WHERE organization_id = $1::uuid AND month = $2::date", [organizationId, month]),
      db.query("SELECT id, category, amount, description, created_at FROM company_monthly_expenses WHERE organization_id = $1::uuid AND month = $2::date ORDER BY created_at DESC", [organizationId, month]),
      db.query(
        "SELECT COALESCE(SUM(a.labor_cost) FILTER (WHERE a.status = 'approved'), 0) AS labor_cost, COUNT(*) FILTER (WHERE a.clock_in_at IS NOT NULL AND a.clock_out_at IS NOT NULL AND a.status = 'approved')::int AS approved_shifts " +
        "FROM attendance a JOIN shifts s ON s.id = a.shift_id AND s.organization_id = a.organization_id " +
        "WHERE a.organization_id = $1::uuid AND s.start_time >= $2::date AND s.start_time < ($2::date + INTERVAL '1 month') " +
        "AND NOT EXISTS (SELECT 1 FROM employee_monthly_payrolls p WHERE p.employee_id = s.employee_id AND p.month = $2::date)",
        [organizationId, month],
      ),
      db.query(
        "SELECT COALESCE(SUM(labor_cost), 0) AS labor_cost FROM manual_attendance " +
        "WHERE organization_id = $1::uuid AND attendance_date >= $2::date " +
        "AND attendance_date < ($2::date + INTERVAL '1 month') AND status = 'approved' " +
        "AND NOT EXISTS (SELECT 1 FROM employee_monthly_payrolls p WHERE p.employee_id = manual_attendance.employee_id AND p.month = $2::date)",
        [organizationId, month],
      ),
      db.query(
        "SELECT COALESCE(SUM(gross_earnings), 0) AS payroll_cost FROM employee_monthly_payrolls WHERE organization_id = $1::uuid AND month = $2::date",
        [organizationId, month],
      ),
      db.query(
        "SELECT COUNT(DISTINCT s.employee_id)::int AS employees_with_shifts, " +
        "COUNT(*) FILTER (WHERE a.clock_in_at IS NOT NULL AND a.clock_out_at IS NOT NULL)::int AS completed_clock_records " +
        "FROM shifts s LEFT JOIN attendance a ON a.shift_id = s.id AND a.organization_id = s.organization_id " +
        "WHERE s.organization_id = $1::uuid AND s.start_time >= $2::date AND s.start_time < ($2::date + INTERVAL '1 month')",
        [organizationId, month],
      ),
      db.query(
        "SELECT COUNT(*) FILTER (WHERE current_payroll.id IS NOT NULL AND current_payroll.payment_status = 'paid')::int AS employees_paid, " +
        "COUNT(*) FILTER (WHERE current_payroll.id IS NULL AND (EXISTS (SELECT 1 FROM shifts s WHERE s.employee_id = u.id AND s.organization_id = u.organization_id AND s.start_time >= $2::date AND s.start_time < ($2::date + INTERVAL '1 month')) OR EXISTS (SELECT 1 FROM manual_attendance ma WHERE ma.employee_id = u.id AND ma.organization_id = u.organization_id AND ma.attendance_date >= $2::date AND ma.attendance_date < ($2::date + INTERVAL '1 month'))))::int AS payroll_awaiting_approval, " +
        "COALESCE(SUM(CASE WHEN latest_payroll.payment_status = 'unpaid' THEN latest_payroll.outstanding_balance ELSE 0 END), 0) AS outstanding_employee_payment " +
        "FROM users u " +
        "LEFT JOIN employee_monthly_payrolls current_payroll ON current_payroll.employee_id = u.id AND current_payroll.month = $2::date " +
        "LEFT JOIN LATERAL (SELECT p.payment_status, p.outstanding_balance FROM employee_monthly_payrolls p WHERE p.employee_id = u.id AND p.month <= $2::date ORDER BY p.month DESC LIMIT 1) latest_payroll ON TRUE " +
        "WHERE u.organization_id = $1::uuid AND u.role IN ('staff', 'manager', 'admin')",
        [organizationId, month],
      ),
    ]);

    if (!organization.rows.length) return res.status(404).json({ error: "Company not found." });
    const budgetAmount = Number(budget.rows[0]?.budget_amount || 0);
    const incomeAmount = Number(income.rows[0]?.income_amount || 0);
    const payrollCost = Number(payrollLabor.rows[0]?.payroll_cost || 0);
    const laborCost = payrollCost + Number(labor.rows[0]?.labor_cost || 0) + Number(manualLabor.rows[0]?.labor_cost || 0);
    const expenseTotal = expenses.rows.reduce((sum, row) => sum + Number(row.amount), 0);
    const totalSpending = laborCost + expenseTotal;

    return res.json({
      success: true,
      company: organization.rows[0],
      month: month.slice(0, 7),
      summary: {
        budget: budgetAmount,
        income: incomeAmount,
        labor_cost: laborCost,
        payroll_cost: payrollCost,
        other_expenses: expenseTotal,
        total_spending: totalSpending,
        budget_remaining: budgetAmount - totalSpending,
        budget_utilization: budgetAmount > 0 ? Number(((totalSpending / budgetAmount) * 100).toFixed(2)) : null,
        profit: incomeAmount - totalSpending,
        approved_shifts: Number(labor.rows[0]?.approved_shifts || 0),
        employees_with_shifts: Number(workforce.rows[0]?.employees_with_shifts || 0),
        completed_clock_records: Number(workforce.rows[0]?.completed_clock_records || 0),
        employees_paid: Number(payroll.rows[0]?.employees_paid || 0),
        payroll_awaiting_approval: Number(payroll.rows[0]?.payroll_awaiting_approval || 0),
        outstanding_employee_payment: Number(payroll.rows[0]?.outstanding_employee_payment || 0),
      },
      expenses: expenses.rows,
    });
  } catch (error) {
    console.error("Budget performance summary failed:", error);
    return res.status(500).json({ error: "Unable to load monthly financial performance." });
  }
};

export const saveMonthlyBudget = async (req, res) => {
  const month = validMonth(req.body?.month);
  const organizationId = getOrganizationId(req, req.body?.organization_id);
  const amount = req.body?.budget_amount;
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  if (!organizationId || !canAccessOrganization(req, organizationId)) return res.status(403).json({ error: "Choose a company you are allowed to manage." });
  if (!amountIsValid(amount)) return res.status(400).json({ error: "Enter a valid non-negative budget." });
  try {
    const result = await db.query(
      "INSERT INTO monthly_company_budgets (organization_id, month, budget_amount, notes, created_by, updated_by) " +
      "VALUES ($1::uuid, $2::date, $3, $4, $5::uuid, $5::uuid) " +
      "ON CONFLICT (organization_id, month) DO UPDATE SET budget_amount = EXCLUDED.budget_amount, notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = NOW() " +
      "RETURNING id, organization_id, month, budget_amount, notes",
      [organizationId, month, Number(amount), req.body?.notes || null, req.user.id],
    );
    return res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Monthly budget save failed:", error);
    return res.status(500).json({ error: "Unable to save the monthly budget." });
  }
};

export const saveMonthlyIncome = async (req, res) => {
  const month = validMonth(req.body?.month);
  const organizationId = getOrganizationId(req, req.body?.organization_id);
  const amount = req.body?.income_amount;
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  if (!organizationId || !canAccessOrganization(req, organizationId)) return res.status(403).json({ error: "Choose a company you are allowed to manage." });
  if (!amountIsValid(amount)) return res.status(400).json({ error: "Enter a valid non-negative income amount." });
  try {
    const result = await db.query(
      "INSERT INTO monthly_company_income (organization_id, month, income_amount, description, created_by, updated_by) " +
      "VALUES ($1::uuid, $2::date, $3, $4, $5::uuid, $5::uuid) " +
      "ON CONFLICT (organization_id, month) DO UPDATE SET income_amount = EXCLUDED.income_amount, description = EXCLUDED.description, updated_by = EXCLUDED.updated_by, updated_at = NOW() " +
      "RETURNING id, organization_id, month, income_amount, description",
      [organizationId, month, Number(amount), req.body?.description || null, req.user.id],
    );
    return res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Monthly income save failed:", error);
    return res.status(500).json({ error: "Unable to save monthly income." });
  }
};

export const createMonthlyExpense = async (req, res) => {
  const month = validMonth(req.body?.month);
  const organizationId = getOrganizationId(req, req.body?.organization_id);
  const category = String(req.body?.category || "").trim();
  const description = String(req.body?.description || "").trim();
  const amount = req.body?.amount;
  if (!month) return res.status(400).json({ error: "Month must use YYYY-MM format." });
  if (!organizationId || !canAccessOrganization(req, organizationId)) return res.status(403).json({ error: "Choose a company you are allowed to manage." });
  if (!category || !description || !amountIsValid(amount, false)) return res.status(400).json({ error: "Category, description and a positive amount are required." });
  try {
    const result = await db.query(
      "INSERT INTO company_monthly_expenses (organization_id, month, category, amount, description, created_by, updated_by) " +
      "VALUES ($1::uuid, $2::date, $3, $4, $5, $6::uuid, $6::uuid) RETURNING *",
      [organizationId, month, category, Number(amount), description, req.user.id],
    );
    return res.status(201).json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("Monthly expense create failed:", error);
    return res.status(500).json({ error: "Unable to add this expense." });
  }
};

export const deleteMonthlyExpense = async (req, res) => {
  try {
    const result = await db.query(
      "DELETE FROM company_monthly_expenses WHERE id = $1::uuid AND ($2::boolean OR organization_id = $3::uuid) RETURNING id",
      [req.params.expenseId, req.user.role === "developer", req.user.organizationId || null],
    );
    if (!result.rows.length) return res.status(404).json({ error: "Expense not found in your company." });
    return res.json({ success: true });
  } catch (error) {
    console.error("Monthly expense delete failed:", error);
    return res.status(500).json({ error: "Unable to delete this expense." });
  }
};
