import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Building2,
  CalendarDays,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/authContext";
import "./BudgetPerformance.css";
import PayrollManagement from "./PayrollManagement";

const currentMonth = () => new Date().toISOString().slice(0, 7);
const number = (value) =>
  Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

function Metric({ label, value, detail }) {
  return (
    <article className="bp-metric">
      <span>{label}</span>
      <strong>{number(value)}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

export default function BudgetPerformance() {
  const { user } = useAuth();
  const isDeveloper = user?.role === "developer";
  const [companies, setCompanies] = useState([]);
  const [organizationId, setOrganizationId] = useState(
    user?.organizationId || "",
  );
  const [month, setMonth] = useState(currentMonth());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [incomeAmount, setIncomeAmount] = useState("");
  const [expense, setExpense] = useState({
    category: "",
    amount: "",
    description: "",
  });
  const [showExpenseForm, setShowExpenseForm] = useState(false);

  const loadCompanies = useCallback(async () => {
    const response = await apiClient.get("/budget-performance/companies");
    const rows = response.data?.data || [];
    setCompanies(rows);
    if (!isDeveloper && rows[0]?.id) setOrganizationId(rows[0].id);
    if (isDeveloper && !organizationId && rows[0]?.id)
      setOrganizationId(rows[0].id);
  }, [isDeveloper, organizationId]);

  const loadSummary = useCallback(async () => {
    if (!organizationId || !month) return;
    setLoading(true);
    setError("");
    try {
      const response = await apiClient.get("/budget-performance/summary", {
        params: { month, organization_id: organizationId },
      });
      const next = response.data;
      setData(next);
      setBudgetAmount(String(next.summary?.budget ?? 0));
      setIncomeAmount(String(next.summary?.income ?? 0));
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          "Unable to load this month's performance.",
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId, month]);

  useEffect(() => {
    loadCompanies().catch((requestError) =>
      setError(
        requestError.response?.data?.error || "Unable to load companies.",
      ),
    );
  }, [loadCompanies]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const saveFinancialValue = async (kind) => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (kind === "budget") {
        await apiClient.put("/budget-performance/budget", {
          month,
          organization_id: organizationId,
          budget_amount: budgetAmount,
        });
      } else {
        await apiClient.put("/budget-performance/income", {
          month,
          organization_id: organizationId,
          income_amount: incomeAmount,
        });
      }
      setNotice(
        kind === "budget" ? "Monthly budget saved." : "Monthly income saved.",
      );
      await loadSummary();
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to save this value.",
      );
    } finally {
      setSaving(false);
    }
  };

  const addExpense = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiClient.post("/budget-performance/expenses", {
        ...expense,
        month,
        organization_id: organizationId,
      });
      setExpense({ category: "", amount: "", description: "" });
      setShowExpenseForm(false);
      setNotice("Monthly expense added.");
      await loadSummary();
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to add this expense.",
      );
    } finally {
      setSaving(false);
    }
  };

  const removeExpense = async (expenseId) => {
    if (!window.confirm("Delete this expense?")) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await apiClient.delete(
        `/budget-performance/expenses/${encodeURIComponent(expenseId)}`,
      );
      setNotice("Expense deleted.");
      await loadSummary();
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to delete this expense.",
      );
    } finally {
      setSaving(false);
    }
  };

  const summary = data?.summary || {};
  const budgetBarWidth = Math.min(100, Math.max(0, Number(summary.budget_utilization || 0)));
  const companyName =
    data?.company?.name ||
    companies.find((item) => item.id === organizationId)?.name ||
    "Company";

  return (
    <section className="bp-page">
      <header className="bp-header">
        <div>
          <span className="bp-eyebrow">
            <BarChart3 size={14} /> COMPANY FINANCIALS
          </span>
          <h1>Budget &amp; Performance</h1>
          <p>Monthly company spending, income and performance overview.</p>
        </div>
        <div className={`bp-filters${isDeveloper ? "" : " bp-filters-single"}`}>
          {isDeveloper && (
            <label>
              <span>Company</span>
              <select
                value={organizationId}
                onChange={(event) => setOrganizationId(event.target.value)}
              >
                <option value="">Select company</option>
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            <span>Month</span>
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </label>
        </div>
      </header>

      {error && (
        <div className="bp-alert bp-alert-error" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="bp-alert bp-alert-success" role="status">
          {notice}
        </div>
      )}
      {!organizationId ? (
        <div className="bp-empty">
          <Building2 size={24} />
          <strong>Select a company</strong>
          <span>Choose a company to view its monthly performance.</span>
        </div>
      ) : loading ? (
        <div className="bp-empty">Loading monthly performance…</div>
      ) : (
        <>
          <div className="bp-company-line">
            <strong>{companyName}</strong>
            <span>{month}</span>
          </div>
          <div className="bp-metrics">
            <Metric label="Monthly budget" value={summary.budget} />
            <Metric
              label="Total spending"
              value={summary.total_spending}
              detail={`Labour ${number(summary.labor_cost)} · Other ${number(summary.other_expenses)}`}
            />
            <Metric label="Budget remaining" value={summary.budget_remaining} />
            <Metric label="Actual income" value={summary.income} />
            <Metric label="Profit" value={summary.profit} />
          </div>
          <section className="bp-budget-usage" aria-label="Budget utilisation">
            <div className="bp-budget-usage-heading">
              <strong>Budget utilisation</strong>
              <span>
                {summary.budget_utilization == null
                  ? "No budget allocated"
                  : `${summary.budget_utilization}% utilised`}
              </span>
            </div>
            <div
              className="bp-progress-track"
              role="progressbar"
              aria-valuenow={budgetBarWidth}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="Budget used"
            >
              <span style={{ width: `${budgetBarWidth}%` }} />
            </div>
            <small>
              {number(summary.total_spending)} spent of {number(summary.budget)} allocated
            </small>
          </section>
          <section className="bp-panel bp-financial-entries">
            <div className="bp-panel-heading">
              <Wallet size={18} />
              <div>
                <h2>Monthly figures</h2>
                <p>Update the budget and actual income for this month.</p>
              </div>
            </div>
            <div className="bp-entry-grid">
              <div className="bp-entry-card">
                <label>
                  Monthly budget
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={budgetAmount}
                    onChange={(event) => setBudgetAmount(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveFinancialValue("budget")}
                >
                  Save budget
                </button>
              </div>
              <div className="bp-entry-card">
                <label>
                  Actual monthly income
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={incomeAmount}
                    onChange={(event) => setIncomeAmount(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => saveFinancialValue("income")}
                >
                  Save income
                </button>
              </div>
            </div>
          </section>
          <section className="bp-panel bp-workforce">
            <div className="bp-panel-heading">
              <CalendarDays size={18} />
              <div>
                <h2>Monthly workforce</h2>
                <p>Shift, attendance and payroll activity.</p>
              </div>
              <span className="bp-pending-count">
                {number(summary.payroll_awaiting_approval)} awaiting payroll
              </span>
            </div>
            <div className="bp-workforce-stats">
              <div>
                <strong>{number(summary.approved_shifts)}</strong>
                <span>Approved shifts</span>
              </div>
              <div>
                <strong>{number(summary.employees_with_shifts)}</strong>
                <span>Employees with shifts</span>
              </div>
              <div>
                <strong>{number(summary.completed_clock_records)}</strong>
                <span>Completed clock records</span>
              </div>
            </div>
          </section>
          <section className="bp-panel bp-expenses">
            <div className="bp-panel-heading bp-expense-heading">
              <Plus size={18} />
              <div>
                <h2>Other company expenses</h2>
                <p>Individual expense items for the selected month.</p>
              </div>
              <button
                type="button"
                className="bp-add-button"
                onClick={() => setShowExpenseForm((current) => !current)}
                aria-expanded={showExpenseForm}
              >
                <Plus size={15} />
                {showExpenseForm ? "Cancel" : "Add expense"}
              </button>
            </div>
            {showExpenseForm && (
            <form className="bp-expense-form" onSubmit={addExpense}>
              <label>
                Category
                <input
                  required
                  value={expense.category}
                  onChange={(event) =>
                    setExpense({ ...expense, category: event.target.value })
                  }
                  placeholder="e.g. Rent"
                />
              </label>
              <label>
                Amount
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={expense.amount}
                  onChange={(event) =>
                    setExpense({ ...expense, amount: event.target.value })
                  }
                  placeholder="0"
                />
              </label>
              <label>
                Description
                <input
                  required
                  value={expense.description}
                  onChange={(event) =>
                    setExpense({ ...expense, description: event.target.value })
                  }
                  placeholder="Expense details"
                />
              </label>
              <button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save expense"}
              </button>
            </form>
            )}
            <div className="bp-expense-list">
              {!data?.expenses?.length ? (
                <p className="bp-muted">No expenses recorded for this month.</p>
              ) : (
                data.expenses.map((item) => (
                  <div className="bp-expense-item" key={item.id}>
                    <div>
                      <strong>{item.category}</strong>
                      <span>{item.description}</span>
                    </div>
                    <strong>{number(item.amount)}</strong>
                    <button
                      type="button"
                      aria-label={`Delete ${item.category} expense`}
                      disabled={saving}
                      onClick={() => removeExpense(item.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
          <p className="bp-footnote">
            All figures are displayed as plain numbers. Profit is actual income
            minus labour cost and recorded company expenses; budget remaining is
            calculated separately.
          </p>
          <details className="bp-payroll-settings">
            <summary>
              <span>
                <strong>Shared payroll settings</strong>
                <small>Bonus catalogue and tax rules</small>
              </span>
              <span className="bp-settings-toggle">Configure</span>
            </summary>
            <PayrollManagement
              organizationId={organizationId}
              month={month}
              isDeveloper={isDeveloper}
              onMonthChange={setMonth}
              settingsOnly
            />
          </details>
        </>
      )}
    </section>
  );
}
