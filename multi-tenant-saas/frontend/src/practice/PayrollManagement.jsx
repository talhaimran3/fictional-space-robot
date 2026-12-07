import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import apiClient from "../api/client";
import "./PayrollManagement.css";

const fmt = (value) =>
  Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const clock = (value) =>
  value
    ? new Date(value).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const dateLabel = (value) =>
  value ? new Date(value).toLocaleDateString() : "—";
const todayMonth = () => new Date().toISOString().slice(0, 7);
const previousMonth = (value) => {
  const [year, month] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return date.toISOString().slice(0, 7);
};
const taxYearForMonth = (month) => {
  const [year, number] = month.split("-").map(Number);
  return number >= 7
    ? `${year}-${String(year + 1).slice(-2)}`
    : `${year - 1}-${String(year).slice(-2)}`;
};

function Modal({ title, onClose, children }) {
  return (
    <div
      className="pm-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="pm-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h3>{title}</h3>
          <button
            type="button"
            className="pm-icon-button"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

export default function PayrollManagement({
  organizationId,
  month,
  isDeveloper,
  onMonthChange,
  initialEmployeeId = "",
  embedded = false,
  settingsOnly = false,
}) {
  const [employees, setEmployees] = useState([]);
  const [selectedId, setSelectedId] = useState(initialEmployeeId);
  const [preview, setPreview] = useState(null);
  const [savedPayroll, setSavedPayroll] = useState(null);
  const [config, setConfig] = useState({
    bonuses: [],
    tax_slabs: [],
    tax_years: [],
  });
  const [selectedBonuses, setSelectedBonuses] = useState([]);
  const [adjustment, setAdjustment] = useState({
    adjustment_type: "addition",
    category: "",
    amount: "",
    reason: "",
    notes: "",
    is_taxable: true,
  });
  const [bonusModal, setBonusModal] = useState(false);
  const [taxModal, setTaxModal] = useState(false);
  const [bonusForm, setBonusForm] = useState({
    id: "",
    name: "",
    category: "Performance",
    amount: "",
    is_taxable: true,
  });
  const [taxForm, setTaxForm] = useState({
    tax_year: taxYearForMonth(month),
    annual_lower_limit: "",
    annual_upper_limit: "",
    base_tax: "0",
    marginal_rate: "0",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");

  const loadConfig = useCallback(async () => {
    const response = await apiClient.get("/payroll-config");
    setConfig(response.data || { bonuses: [], tax_slabs: [], tax_years: [] });
  }, []);

  const loadEmployees = useCallback(async () => {
    if (settingsOnly || !organizationId || !month) return;
    const response = await apiClient.get("/payroll/employees", {
      params: { month, organization_id: organizationId },
    });
    const rows = response.data?.employees || [];
    setEmployees(rows);
    if (!rows.some((row) => row.id === selectedId))
      setSelectedId(rows[0]?.id || "");
  }, [organizationId, month, selectedId, settingsOnly]);

  const loadPreview = useCallback(async () => {
    if (!selectedId || !month) {
      setPreview(null);
      setSavedPayroll(null);
      return;
    }
    const response = await apiClient.get(
      `/payroll/employee/${encodeURIComponent(selectedId)}/${month}`,
    );
    setSavedPayroll(response.data.payroll);
    const snapshot = response.data.payroll?.snapshot;
    setPreview(
      snapshot
        ? { ...response.data.preview, ...snapshot }
        : response.data.preview,
    );
    setSelectedBonuses(
      (response.data.preview?.bonuses || []).map((item) => item.bonus_id),
    );
  }, [selectedId, month]);

  const refresh = useCallback(async () => {
    setError("");
    try {
      await Promise.all([
        loadConfig(),
        settingsOnly ? Promise.resolve() : loadEmployees(),
      ]);
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to load payroll data.",
      );
    }
  }, [loadConfig, loadEmployees, settingsOnly]);

  useEffect(() => {
    refresh();
  }, [refresh]);
  useEffect(() => {
    if (!selectedId) return;
    loadPreview().catch((requestError) =>
      setError(
        requestError.response?.data?.error ||
          "Unable to load employee payroll.",
      ),
    );
  }, [selectedId, month, organizationId, loadPreview]);

  useEffect(() => {
    if (!preview) {
      setHourlyRate("");
      return;
    }
    setHourlyRate(String(preview.hourly_rate ?? ""));
  }, [preview]);

  const activeBonuses = useMemo(
    () => (config.bonuses || []).filter((bonus) => bonus.is_active),
    [config.bonuses],
  );
  const isLocked = Boolean(savedPayroll);
  const monthHasEnded = month < todayMonth();

  const reloadCurrent = async () => {
    await Promise.all([loadPreview(), loadEmployees(), loadConfig()]);
  };

  const saveHourlyRate = async () => {
    const parsedRate = Number(hourlyRate);
    if (
      !selectedId ||
      hourlyRate.trim() === "" ||
      !Number.isFinite(parsedRate) ||
      parsedRate < 0
    ) {
      setError("Enter a valid non-negative hourly wage.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiClient.put(
        `/attendance/monthly-rate/${encodeURIComponent(selectedId)}/${month}`,
        { hourly_rate: parsedRate },
      );
      await reloadCurrent();
      setNotice(
        `Hourly wage saved for ${month}. Payroll has been recalculated.`,
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          "Unable to save this month's hourly wage.",
      );
    } finally {
      setBusy(false);
    }
  };

  const saveBonusSelection = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiClient.put(`/payroll/employee/${selectedId}/${month}/bonuses`, {
        bonus_ids: selectedBonuses,
      });
      await reloadCurrent();
      setNotice("Employee bonuses saved for this month.");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Unable to save bonuses.");
    } finally {
      setBusy(false);
    }
  };

  const addAdjustment = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiClient.post(
        `/payroll/employee/${selectedId}/${month}/adjustments`,
        adjustment,
      );
      setAdjustment({
        adjustment_type: "addition",
        category: "",
        amount: "",
        reason: "",
        notes: "",
        is_taxable: true,
      });
      await reloadCurrent();
      setNotice("Payroll adjustment added.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to add adjustment.",
      );
    } finally {
      setBusy(false);
    }
  };

  const removeAdjustment = async (id) => {
    if (!window.confirm("Delete this adjustment?")) return;
    setBusy(true);
    setError("");
    try {
      await apiClient.delete(`/payroll/adjustments/${id}`);
      await reloadCurrent();
      setNotice("Adjustment deleted.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to delete adjustment.",
      );
    } finally {
      setBusy(false);
    }
  };

  const approvePayroll = async () => {
    if (
      !window.confirm(
        "Approve and lock this employee's payroll for the selected month? Attendance will also be approved. This cannot be edited afterwards.",
      )
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await apiClient.post(`/payroll/employee/${selectedId}/${month}/approve`);
      await reloadCurrent();
      setNotice("Payroll approved and locked. Payment is now marked Unpaid.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to approve payroll.",
      );
    } finally {
      setBusy(false);
    }
  };

  const markPaid = async () => {
    if (
      !savedPayroll?.id ||
      !window.confirm(
        "Confirm the full approved amount has been paid to this employee? Partial payments are not supported.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await apiClient.post(`/payroll/${savedPayroll.id}/mark-paid`);
      await reloadCurrent();
      setNotice("Payroll marked Paid in Full.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to record payment.",
      );
    } finally {
      setBusy(false);
    }
  };

  const openBonus = (bonus = null) => {
    setBonusForm(
      bonus
        ? {
            id: bonus.id,
            name: bonus.name,
            category: bonus.category,
            amount: String(bonus.amount),
            is_taxable: bonus.is_taxable,
          }
        : {
            id: "",
            name: "",
            category: "Performance",
            amount: "",
            is_taxable: true,
          },
    );
    setBonusModal(true);
  };
  const saveBonus = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = {
        name: bonusForm.name,
        category: bonusForm.category,
        amount: bonusForm.amount,
        is_taxable: bonusForm.is_taxable,
      };
      if (bonusForm.id)
        await apiClient.put(`/payroll-config/bonuses/${bonusForm.id}`, body);
      else await apiClient.post("/payroll-config/bonuses", body);
      setBonusModal(false);
      await Promise.all([loadConfig(), loadPreview()]);
      setNotice("Shared bonus catalogue saved.");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Unable to save bonus.");
    } finally {
      setBusy(false);
    }
  };
  const archiveBonus = async (bonus) => {
    if (
      !window.confirm(
        `Archive “${bonus.name}”? Existing approved payroll snapshots will remain unchanged.`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await apiClient.delete(`/payroll-config/bonuses/${bonus.id}`);
      await Promise.all([loadConfig(), loadPreview()]);
      setNotice("Bonus archived.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to archive bonus.",
      );
    } finally {
      setBusy(false);
    }
  };

  const openTax = (slab = null) => {
    setTaxForm(
      slab
        ? {
            tax_year: slab.tax_year,
            annual_lower_limit: String(slab.annual_lower_limit),
            annual_upper_limit:
              slab.annual_upper_limit == null
                ? ""
                : String(slab.annual_upper_limit),
            base_tax: String(slab.base_tax),
            marginal_rate: String(Number(slab.marginal_rate) * 100),
          }
        : {
            tax_year: taxYearForMonth(month),
            annual_lower_limit: "",
            annual_upper_limit: "",
            base_tax: "0",
            marginal_rate: "0",
          },
    );
    setTaxModal(true);
  };
  const saveTax = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await apiClient.post("/payroll-config/tax-slabs", {
        ...taxForm,
        marginal_rate: Number(taxForm.marginal_rate) / 100,
      });
      setTaxModal(false);
      await Promise.all([loadConfig(), loadPreview()]);
      setNotice("Tax slab saved.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to save tax slab.",
      );
    } finally {
      setBusy(false);
    }
  };
  const deleteTax = async (slab) => {
    if (
      !window.confirm(
        `Delete the ${slab.tax_year} slab starting at ${fmt(slab.annual_lower_limit)}?`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await apiClient.delete(`/payroll-config/tax-slabs/${slab.id}`);
      await Promise.all([loadConfig(), loadPreview()]);
      setNotice("Tax slab deleted.");
    } catch (requestError) {
      setError(
        requestError.response?.data?.error || "Unable to delete tax slab.",
      );
    } finally {
      setBusy(false);
    }
  };

  const line = (label, value, emphasize = false) => (
    <div className={`pm-line ${emphasize ? "pm-line-strong" : ""}`}>
      <span>{label}</span>
      <strong>{fmt(value)}</strong>
    </div>
  );

  return (
    <section
      className={`pm-section${embedded ? " pm-embedded" : ""}`}
      id="employee-payroll-review"
    >
      {!embedded && (
        <header className="pm-section-heading">
          <div>
            <span className="bp-eyebrow">
              <ClipboardCheck size={14} />{" "}
              {settingsOnly ? "PAYROLL SETTINGS" : "EMPLOYEE PAYROLL"}
            </span>
            <h2>
              {settingsOnly
                ? "Shared payroll settings"
                : "Monthly payroll review & approval"}
            </h2>
            <p>
              {settingsOnly
                ? "Manage the shared bonus catalogue and tax rules. Employee payroll approval is handled from Timesheets."
                : "Review each employee separately, then approve and lock their monthly payroll."}
            </p>
          </div>
        </header>
      )}
      {!embedded && !settingsOnly && month === todayMonth() && (
        <div className="pm-month-prompt">
          <div>
            <strong>Previous month payroll review</strong>
            <span>
              Review attendance and approve each employee for{" "}
              {previousMonth(month)}.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onMonthChange?.(previousMonth(month))}
          >
            Review {previousMonth(month)}
          </button>
        </div>
      )}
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

      {!settingsOnly && (
        <div className="pm-workspace">
          {!embedded && (
            <aside className="pm-employee-list">
              <div className="pm-list-heading">
                <strong>Employees</strong>
                <span>{employees.length}</span>
              </div>
              {!employees.length ? (
                <p className="bp-muted">
                  No staff employees found in this company.
                </p>
              ) : (
                employees.map((employee) => (
                  <button
                    type="button"
                    key={employee.id}
                    className={
                      selectedId === employee.id
                        ? "pm-employee active"
                        : "pm-employee"
                    }
                    onClick={() => setSelectedId(employee.id)}
                  >
                    <span className="pm-avatar">
                      {(employee.full_name || "?").slice(0, 1).toUpperCase()}
                    </span>
                    <span className="pm-employee-copy">
                      <strong>{employee.full_name}</strong>
                      <small>
                        {employee.payment_status
                          ? employee.payment_status === "paid"
                            ? "Paid in Full"
                            : "Unpaid"
                          : "Awaiting approval"}
                      </small>
                    </span>
                    <span
                      className={
                        employee.payment_status === "paid"
                          ? "pm-status paid"
                          : employee.payroll_id
                            ? "pm-status unpaid"
                            : "pm-status pending"
                      }
                    />
                  </button>
                ))
              )}
            </aside>
          )}

<<<<<<< HEAD
      {embedded && <nav className="pm-desk-nav" aria-label="Payroll review sections">
        <span className="pm-desk-nav-label">REVIEW SECTIONS</span>
        <a href="#pm-desk-overview"><ClipboardCheck size={15} /> Overview</a>
        <a href="#pm-desk-attendance"><CheckCircle2 size={15} /> Attendance</a>
        <a href="#pm-desk-wages"><CircleDollarSign size={15} /> Wages &amp; earnings</a>
        <a href="#pm-desk-bonuses"><Plus size={15} /> Bonuses</a>
        <a href="#pm-desk-adjustments"><Settings2 size={15} /> Adjustments</a>
        <a href="#pm-desk-tax"><CircleDollarSign size={15} /> Tax</a>
        <a href="#pm-desk-approval"><ClipboardCheck size={15} /> Approval</a>
      </nav>}
      <div className="pm-review">
        {!preview ? <div className="bp-empty">Select an employee to review their payroll.</div> : <>
          <div className="pm-employee-header"><div><h3>{preview.employee.full_name}</h3><p>{preview.employee.email} · {month} · Tax year {preview.tax_year}</p></div>{savedPayroll && <span className={savedPayroll.payment_status === "paid" ? "pm-pill paid" : "pm-pill unpaid"}>{savedPayroll.payment_status === "paid" ? "Paid in Full" : "Unpaid"}</span>}</div>
          {isLocked && <div className="pm-lock-note"><CheckCircle2 size={16} /> Approved on {new Date(savedPayroll.approved_at).toLocaleDateString()}. This payroll is locked; its saved snapshot is preserved.</div>}
          <div className="pm-payroll-grid" id="pm-desk-overview">
            <article className="pm-card" id="pm-desk-attendance"><h4>Attendance &amp; rate</h4>{line("Approved / reviewable shifts", preview.completed_shifts)}{line("Manual attendance records", preview.completed_manual_records)}{line("Hours worked", preview.hours_worked)}{line("Hourly rate", preview.hourly_rate)}
              <div className="pm-hourly-rate-editor">
                <label htmlFor="pm-hourly-wage">Hourly wage</label>
                <div>
                  <input
                    id="pm-hourly-wage"
                    type="number"
                    min="0"
                    step="0.01"
                    value={hourlyRate}
                    onChange={(event) => setHourlyRate(event.target.value)}
                    placeholder="Enter hourly wage"
                    disabled={busy || isLocked}
                  />
=======
          <div className="pm-review">
            {!preview ? (
              <div className="bp-empty">
                Select an employee to review their payroll.
              </div>
            ) : (
              <>
                <div className="pm-employee-header">
                  <div>
                    <h3>{preview.employee.full_name}</h3>
                    <p>
                      {preview.employee.email} · {month} · Tax year{" "}
                      {preview.tax_year}
                    </p>
                  </div>
                  {savedPayroll && (
                    <span
                      className={
                        savedPayroll.payment_status === "paid"
                          ? "pm-pill paid"
                          : "pm-pill unpaid"
                      }
                    >
                      {savedPayroll.payment_status === "paid"
                        ? "Paid in Full"
                        : "Unpaid"}
                    </span>
                  )}
                </div>
                {isLocked && (
                  <div className="pm-lock-note">
                    <CheckCircle2 size={16} /> Approved on{" "}
                    {new Date(savedPayroll.approved_at).toLocaleDateString()}.
                    This payroll is locked; its saved snapshot is preserved.
                  </div>
                )}
                <div className="pm-payroll-grid">
                  <article className="pm-card">
                    <h4>Attendance &amp; rate</h4>
                    {line(
                      "Approved / reviewable shifts",
                      preview.completed_shifts,
                    )}
                    {line(
                      "Manual attendance records",
                      preview.completed_manual_records,
                    )}
                    {line("Hours worked", preview.hours_worked)}
                    {line("Hourly rate", preview.hourly_rate)}
                    <div className="pm-hourly-rate-editor">
                      <label htmlFor="pm-hourly-wage">Hourly wage</label>
                      <div>
                        <input
                          id="pm-hourly-wage"
                          type="number"
                          min="0"
                          step="0.01"
                          value={hourlyRate}
                          onChange={(event) =>
                            setHourlyRate(event.target.value)
                          }
                          placeholder="Enter hourly wage"
                          disabled={busy || isLocked}
                        />
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={saveHourlyRate}
                            disabled={busy}
                          >
                            {busy ? "Saving…" : "Save wage"}
                          </button>
                        )}
                      </div>
                      {isLocked && (
                        <small>
                          Hourly wage is locked with this approved payroll.
                        </small>
                      )}
                    </div>
                  </article>
                  <article className="pm-card">
                    <h4>Earnings &amp; deductions</h4>
                    {line(
                      "Current month earned wages",
                      preview.current_month_wages,
                    )}
                    {line(
                      "Previous outstanding wages",
                      preview.previous_outstanding_wages,
                    )}
                    {line("Bonuses", preview.bonuses_total)}
                    {line("Other additions", preview.additions_total)}
                    {line("Gross earnings", preview.gross_earnings, true)}
                    {line(
                      "Deductions / salary docks",
                      preview.deductions_total,
                    )}
                    {line("Taxable salary", preview.taxable_salary)}
                  </article>
                  <article className="pm-card">
                    <h4>Income tax &amp; take-home</h4>
                    {line("Taxable income year-to-date", preview.taxable_ytd)}
                    {line(
                      "Projected annual taxable salary",
                      preview.projected_annual_taxable,
                    )}
                    {line("Estimated annual tax", preview.annual_tax_estimate)}
                    {line("Tax already deducted YTD", preview.tax_paid_ytd)}
                    {line("This month's income tax", preview.income_tax)}
                    {line(
                      "Final take-home amount due",
                      preview.final_take_home,
                      true,
                    )}
                  </article>
                </div>

                {preview.approval_blockers?.length > 0 && (
                  <div className="pm-blockers">
                    <strong>Approval blocked</strong>
                    <ul>
                      {preview.approval_blockers.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="pm-card pm-attendance-card">
                  <h4>Attendance review</h4>
                  <p>
                    Check every scheduled shift and manual attendance record
                    before approving payroll.
                  </p>
                  <div className="pm-attendance-scroll">
                    <table className="pm-attendance-table">
                      <thead>
                        <tr>
                          <th>Date / record</th>
                          <th>Clock in</th>
                          <th>Clock out</th>
                          <th>Hours</th>
                          <th>Status</th>
                          <th>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(preview.attendance_records || []).map((record) => (
                          <tr key={record.id}>
                            <td>
                              <strong>{dateLabel(record.date)}</strong>
                              <small>
                                {record.type} · {record.label}
                              </small>
                            </td>
                            <td>{clock(record.clock_in_at)}</td>
                            <td>{clock(record.clock_out_at)}</td>
                            <td>
                              {record.worked_hours == null
                                ? "—"
                                : fmt(record.worked_hours)}
                            </td>
                            <td>
                              <span
                                className={`pm-attendance-status ${record.status}`}
                              >
                                {record.status.replaceAll("_", " ")}
                              </span>
                            </td>
                            <td>{record.notes || "—"}</td>
                          </tr>
                        ))}
                        {!(preview.attendance_records || []).length && (
                          <tr>
                            <td colSpan="6">
                              No attendance records for this employee in this
                              month.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="pm-card pm-editor-card">
                  <div className="pm-card-title">
                    <div>
                      <h4>Bonuses</h4>
                      <p>
                        Choose from the shared bonus catalogue. Amounts are
                        filled automatically.
                      </p>
                    </div>
                  </div>
                  {activeBonuses.length ? (
                    <div className="pm-check-list">
                      {activeBonuses.map((bonus) => (
                        <label key={bonus.id}>
                          <input
                            type="checkbox"
                            disabled={isLocked}
                            checked={selectedBonuses.includes(bonus.id)}
                            onChange={(event) =>
                              setSelectedBonuses((current) =>
                                event.target.checked
                                  ? [...current, bonus.id]
                                  : current.filter((id) => id !== bonus.id),
                              )
                            }
                          />
                          <span>
                            <strong>{bonus.name}</strong>
                            <small>
                              {bonus.category} · {fmt(bonus.amount)} ·{" "}
                              {bonus.is_taxable ? "Taxable" : "Non-taxable"}
                            </small>
                          </span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="bp-muted">
                      No active shared bonuses configured.
                    </p>
                  )}
>>>>>>> e2a0297 (did few edits)
                  {!isLocked && (
                    <button
                      type="button"
                      className="pm-secondary-button"
                      disabled={busy}
                      onClick={saveBonusSelection}
                    >
                      Save selected bonuses
                    </button>
                  )}
                </div>
<<<<<<< HEAD
                {isLocked && <small>Hourly wage is locked with this approved payroll.</small>}
              </div>
            </article>
            <article className="pm-card" id="pm-desk-wages"><h4>Earnings &amp; deductions</h4>{line("Current month earned wages", preview.current_month_wages)}{line("Previous outstanding wages", preview.previous_outstanding_wages)}{line("Bonuses", preview.bonuses_total)}{line("Other additions", preview.additions_total)}{line("Gross earnings", preview.gross_earnings, true)}{line("Deductions / salary docks", preview.deductions_total)}{line("Taxable salary", preview.taxable_salary)}</article>
            <article className="pm-card" id="pm-desk-tax"><h4>Income tax &amp; take-home</h4>{line("Taxable income year-to-date", preview.taxable_ytd)}{line("Projected annual taxable salary", preview.projected_annual_taxable)}{line("Estimated annual tax", preview.annual_tax_estimate)}{line("Tax already deducted YTD", preview.tax_paid_ytd)}{line("This month's income tax", preview.income_tax)}{line("Final take-home amount due", preview.final_take_home, true)}</article>
          </div>

          {preview.approval_blockers?.length > 0 && <div className="pm-blockers"><strong>Approval blocked</strong><ul>{preview.approval_blockers.map((item) => <li key={item}>{item}</li>)}</ul></div>}

          <div className="pm-card pm-attendance-card" id="pm-desk-attendance-details">
            <h4>Attendance review</h4>
            <p>Check every scheduled shift and manual attendance record before approving payroll.</p>
            <div className="pm-attendance-scroll"><table className="pm-attendance-table"><thead><tr><th>Date / record</th><th>Clock in</th><th>Clock out</th><th>Hours</th><th>Status</th><th>Notes</th></tr></thead><tbody>
              {(preview.attendance_records || []).map((record) => <tr key={record.id}><td><strong>{dateLabel(record.date)}</strong><small>{record.type} · {record.label}</small></td><td>{clock(record.clock_in_at)}</td><td>{clock(record.clock_out_at)}</td><td>{record.worked_hours == null ? "—" : fmt(record.worked_hours)}</td><td><span className={`pm-attendance-status ${record.status}`}>{record.status.replaceAll("_", " ")}</span></td><td>{record.notes || "—"}</td></tr>)}
              {!(preview.attendance_records || []).length && <tr><td colSpan="6">No attendance records for this employee in this month.</td></tr>}
            </tbody></table></div>
          </div>

          <div className="pm-card pm-editor-card" id="pm-desk-bonuses">
            <div className="pm-card-title"><div><h4>Bonuses</h4><p>Choose from the shared bonus catalogue. Amounts are filled automatically.</p></div></div>
            {activeBonuses.length ? <div className="pm-check-list">{activeBonuses.map((bonus) => <label key={bonus.id}><input type="checkbox" disabled={isLocked} checked={selectedBonuses.includes(bonus.id)} onChange={(event) => setSelectedBonuses((current) => event.target.checked ? [...current, bonus.id] : current.filter((id) => id !== bonus.id))} /><span><strong>{bonus.name}</strong><small>{bonus.category} · {fmt(bonus.amount)} · {bonus.is_taxable ? "Taxable" : "Non-taxable"}</small></span></label>)}</div> : <p className="bp-muted">No active shared bonuses configured.</p>}
            {!isLocked && <button type="button" className="pm-secondary-button" disabled={busy} onClick={saveBonusSelection}>Save selected bonuses</button>}
          </div>

          <div className="pm-card pm-editor-card" id="pm-desk-adjustments">
            <h4>Monthly additions, deductions &amp; salary docks</h4>
            <p>These entries apply only to {month}; they do not carry into another month.</p>
            {!isLocked && <form className="pm-adjustment-form" onSubmit={addAdjustment}>
              <label>Type<select value={adjustment.adjustment_type} onChange={(event) => setAdjustment({ ...adjustment, adjustment_type: event.target.value, is_taxable: event.target.value === "addition" })}><option value="addition">Addition</option><option value="deduction">Deduction</option><option value="dock">Salary dock</option></select></label>
              <label>Category<input required value={adjustment.category} onChange={(event) => setAdjustment({ ...adjustment, category: event.target.value })} placeholder="e.g. Travel allowance" /></label>
              <label>Amount<input required type="number" min="0.01" step="0.01" value={adjustment.amount} onChange={(event) => setAdjustment({ ...adjustment, amount: event.target.value })} /></label>
              <label>Reason<input required value={adjustment.reason} onChange={(event) => setAdjustment({ ...adjustment, reason: event.target.value })} placeholder="Reason for adjustment" /></label>
              <label>Notes<input value={adjustment.notes} onChange={(event) => setAdjustment({ ...adjustment, notes: event.target.value })} placeholder="Optional notes" /></label>
              {adjustment.adjustment_type === "addition" && <label className="pm-taxable-check"><input type="checkbox" checked={adjustment.is_taxable} onChange={(event) => setAdjustment({ ...adjustment, is_taxable: event.target.checked })} /> Taxable addition</label>}
              <button type="submit" disabled={busy}>Add entry</button>
            </form>}
            <div className="pm-adjustment-list">{preview.adjustments.map((item) => <div key={item.id}><span><strong>{item.category}</strong><small>{item.adjustment_type} · {item.reason}{item.notes ? ` · ${item.notes}` : ""} · {item.is_taxable ? "Taxable" : "Non-taxable"}</small></span><strong>{fmt(item.amount)}</strong>{!isLocked && <button type="button" className="pm-icon-button danger" onClick={() => removeAdjustment(item.id)} aria-label="Delete adjustment"><Trash2 size={15} /></button>}</div>)}</div>
          </div>

          <footer className="pm-approval-footer" id="pm-desk-approval">
            {savedPayroll ? <><div><strong>Approved payroll: {fmt(savedPayroll.final_take_home)}</strong><small>{savedPayroll.payment_status === "paid" ? "Payment recorded in full." : `Outstanding balance: ${fmt(savedPayroll.outstanding_balance)}`}</small></div>{savedPayroll.payment_status === "unpaid" && <button type="button" disabled={busy} onClick={markPaid}>Mark Paid in Full</button>}</> :
              <><div><strong>Ready for approval?</strong><small>{monthHasEnded ? "Approval will approve completed attendance and lock this calculation." : "Approval becomes available after the month has ended."}</small></div><button type="button" disabled={busy || !monthHasEnded || !preview.can_approve} onClick={approvePayroll}>Approve Payroll</button></>}
          </footer>
        </>}
      </div>
      {embedded && preview && <aside className="pm-desk-summary" aria-label="Payroll financial summary">
        <div className="pm-desk-summary-heading">
          <span>PAY SUMMARY</span>
          <strong>{savedPayroll ? (savedPayroll.payment_status === "paid" ? "Paid in Full" : "Approved · Unpaid") : "Pending approval"}</strong>
        </div>
        <div className="pm-desk-summary-lines">
          {line("Current month wages", preview.current_month_wages)}
          {line("Previous outstanding", preview.previous_outstanding_wages)}
          {line("Bonuses", preview.bonuses_total)}
          {line("Other additions", preview.additions_total)}
          {line("Gross earnings", preview.gross_earnings, true)}
          {line("Deductions / docks", preview.deductions_total)}
          {line("Income tax", preview.income_tax)}
        </div>
        <div className="pm-desk-total">
          <span>FINAL TAKE-HOME</span>
          <strong>{fmt(savedPayroll?.final_take_home ?? preview.final_take_home)}</strong>
        </div>
        {preview.approval_blockers?.length > 0 && <div className="pm-desk-summary-warning">
          <strong>{preview.approval_blockers.length} approval issue{preview.approval_blockers.length === 1 ? "" : "s"}</strong>
          <span>See the approval blockers in the review.</span>
        </div>}
        <div className="pm-desk-summary-note">Amounts update when payroll details are saved.</div>
      </aside>}
    </div>}

    {!embedded && <section className="pm-config-grid">
      <article className="pm-card">
        <div className="pm-card-title"><div><h3><Settings2 size={17} /> Shared Bonus Management</h3><p>Same catalogue and amounts are available to all companies.</p></div>{isDeveloper && <button type="button" className="pm-secondary-button" onClick={() => openBonus()}><Plus size={15} /> Add bonus</button>}</div>
        <div className="pm-config-list">{activeBonuses.length ? activeBonuses.map((bonus) => <div key={bonus.id}><span><strong>{bonus.name}</strong><small>{bonus.category} · {bonus.is_taxable ? "Taxable" : "Non-taxable"}</small></span><strong>{fmt(bonus.amount)}</strong>{isDeveloper && <><button type="button" className="pm-icon-button" onClick={() => openBonus(bonus)} aria-label="Edit bonus"><Pencil size={15} /></button><button type="button" className="pm-icon-button danger" onClick={() => archiveBonus(bonus)} aria-label="Archive bonus"><Trash2 size={15} /></button></>}</div>) : <p className="bp-muted">No bonuses configured.</p>}</div>
      </article>
      <article className="pm-card">
        <div className="pm-card-title"><div><h3><CircleDollarSign size={17} /> Tax Management</h3><p>Pakistan salaried slabs, applied cumulatively for July–June.</p></div>{isDeveloper && <button type="button" className="pm-secondary-button" onClick={() => openTax()}><Plus size={15} /> Add slab</button>}</div>
        <div className="pm-tax-table"><div className="pm-tax-head"><span>Tax year</span><span>Annual starting income</span><span>Base tax</span><span>Rate</span><span /></div>
          {(config.tax_slabs || []).filter((slab) => slab.tax_year === taxYearForMonth(month)).map((slab) => <div key={slab.id}><span>{slab.tax_year}</span><span>{fmt(slab.annual_lower_limit)}</span><span>{fmt(slab.base_tax)}</span><span>{(Number(slab.marginal_rate) * 100).toFixed(2)}%</span>{isDeveloper && <span className="pm-tax-actions"><button type="button" className="pm-icon-button" onClick={() => openTax(slab)} aria-label="Edit tax slab"><Pencil size={14} /></button><button type="button" className="pm-icon-button danger" onClick={() => deleteTax(slab)} aria-label="Delete tax slab"><Trash2 size={14} /></button></span>}</div>)}
          {!(config.tax_slabs || []).some((slab) => slab.tax_year === taxYearForMonth(month)) && <p className="bp-muted">No tax slabs loaded for {taxYearForMonth(month)}. Run the payroll migration.</p>}
=======

                <div className="pm-card pm-editor-card">
                  <h4>Monthly additions, deductions &amp; salary docks</h4>
                  <p>
                    These entries apply only to {month}; they do not carry into
                    another month.
                  </p>
                  {!isLocked && (
                    <form
                      className="pm-adjustment-form"
                      onSubmit={addAdjustment}
                    >
                      <label>
                        Type
                        <select
                          value={adjustment.adjustment_type}
                          onChange={(event) =>
                            setAdjustment({
                              ...adjustment,
                              adjustment_type: event.target.value,
                              is_taxable: event.target.value === "addition",
                            })
                          }
                        >
                          <option value="addition">Addition</option>
                          <option value="deduction">Deduction</option>
                          <option value="dock">Salary dock</option>
                        </select>
                      </label>
                      <label>
                        Category
                        <input
                          required
                          value={adjustment.category}
                          onChange={(event) =>
                            setAdjustment({
                              ...adjustment,
                              category: event.target.value,
                            })
                          }
                          placeholder="e.g. Travel allowance"
                        />
                      </label>
                      <label>
                        Amount
                        <input
                          required
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={adjustment.amount}
                          onChange={(event) =>
                            setAdjustment({
                              ...adjustment,
                              amount: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Reason
                        <input
                          required
                          value={adjustment.reason}
                          onChange={(event) =>
                            setAdjustment({
                              ...adjustment,
                              reason: event.target.value,
                            })
                          }
                          placeholder="Reason for adjustment"
                        />
                      </label>
                      <label>
                        Notes
                        <input
                          value={adjustment.notes}
                          onChange={(event) =>
                            setAdjustment({
                              ...adjustment,
                              notes: event.target.value,
                            })
                          }
                          placeholder="Optional notes"
                        />
                      </label>
                      {adjustment.adjustment_type === "addition" && (
                        <label className="pm-taxable-check">
                          <input
                            type="checkbox"
                            checked={adjustment.is_taxable}
                            onChange={(event) =>
                              setAdjustment({
                                ...adjustment,
                                is_taxable: event.target.checked,
                              })
                            }
                          />{" "}
                          Taxable addition
                        </label>
                      )}
                      <button type="submit" disabled={busy}>
                        Add entry
                      </button>
                    </form>
                  )}
                  <div className="pm-adjustment-list">
                    {preview.adjustments.map((item) => (
                      <div key={item.id}>
                        <span>
                          <strong>{item.category}</strong>
                          <small>
                            {item.adjustment_type} · {item.reason}
                            {item.notes ? ` · ${item.notes}` : ""} ·{" "}
                            {item.is_taxable ? "Taxable" : "Non-taxable"}
                          </small>
                        </span>
                        <strong>{fmt(item.amount)}</strong>
                        {!isLocked && (
                          <button
                            type="button"
                            className="pm-icon-button danger"
                            onClick={() => removeAdjustment(item.id)}
                            aria-label="Delete adjustment"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <footer className="pm-approval-footer">
                  {savedPayroll ? (
                    <>
                      <div>
                        <strong>
                          Approved payroll: {fmt(savedPayroll.final_take_home)}
                        </strong>
                        <small>
                          {savedPayroll.payment_status === "paid"
                            ? "Payment recorded in full."
                            : `Outstanding balance: ${fmt(savedPayroll.outstanding_balance)}`}
                        </small>
                      </div>
                      {savedPayroll.payment_status === "unpaid" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={markPaid}
                        >
                          Mark Paid in Full
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <div>
                        <strong>Ready for approval?</strong>
                        <small>
                          {monthHasEnded
                            ? "Approval will approve completed attendance and lock this calculation."
                            : "Approval becomes available after the month has ended."}
                        </small>
                      </div>
                      <button
                        type="button"
                        disabled={
                          busy || !monthHasEnded || !preview.can_approve
                        }
                        onClick={approvePayroll}
                      >
                        Approve Payroll
                      </button>
                    </>
                  )}
                </footer>
              </>
            )}
          </div>
>>>>>>> e2a0297 (did few edits)
        </div>
      )}

      {!embedded && (
        <section className="pm-config-grid">
          <article className="pm-card">
            <div className="pm-card-title">
              <div>
                <h3>
                  <Settings2 size={17} /> Shared Bonus Management
                </h3>
                <p>
                  Same catalogue and amounts are available to all companies.
                </p>
              </div>
              {isDeveloper && (
                <button
                  type="button"
                  className="pm-secondary-button"
                  onClick={() => openBonus()}
                >
                  <Plus size={15} /> Add bonus
                </button>
              )}
            </div>
            <div className="pm-config-list">
              {activeBonuses.length ? (
                activeBonuses.map((bonus) => (
                  <div key={bonus.id}>
                    <span>
                      <strong>{bonus.name}</strong>
                      <small>
                        {bonus.category} ·{" "}
                        {bonus.is_taxable ? "Taxable" : "Non-taxable"}
                      </small>
                    </span>
                    <strong>{fmt(bonus.amount)}</strong>
                    {isDeveloper && (
                      <>
                        <button
                          type="button"
                          className="pm-icon-button"
                          onClick={() => openBonus(bonus)}
                          aria-label="Edit bonus"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="pm-icon-button danger"
                          onClick={() => archiveBonus(bonus)}
                          aria-label="Archive bonus"
                        >
                          <Trash2 size={15} />
                        </button>
                      </>
                    )}
                  </div>
                ))
              ) : (
                <p className="bp-muted">No bonuses configured.</p>
              )}
            </div>
          </article>
          <article className="pm-card">
            <div className="pm-card-title">
              <div>
                <h3>
                  <CircleDollarSign size={17} /> Tax Management
                </h3>
                <p>
                  Pakistan salaried slabs, applied cumulatively for July–June.
                </p>
              </div>
              {isDeveloper && (
                <button
                  type="button"
                  className="pm-secondary-button"
                  onClick={() => openTax()}
                >
                  <Plus size={15} /> Add slab
                </button>
              )}
            </div>
            <div className="pm-tax-table">
              <div className="pm-tax-head">
                <span>Tax year</span>
                <span>Annual starting income</span>
                <span>Base tax</span>
                <span>Rate</span>
                <span />
              </div>
              {(config.tax_slabs || [])
                .filter((slab) => slab.tax_year === taxYearForMonth(month))
                .map((slab) => (
                  <div key={slab.id}>
                    <span>{slab.tax_year}</span>
                    <span>{fmt(slab.annual_lower_limit)}</span>
                    <span>{fmt(slab.base_tax)}</span>
                    <span>
                      {(Number(slab.marginal_rate) * 100).toFixed(2)}%
                    </span>
                    {isDeveloper && (
                      <span className="pm-tax-actions">
                        <button
                          type="button"
                          className="pm-icon-button"
                          onClick={() => openTax(slab)}
                          aria-label="Edit tax slab"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="pm-icon-button danger"
                          onClick={() => deleteTax(slab)}
                          aria-label="Delete tax slab"
                        >
                          <Trash2 size={14} />
                        </button>
                      </span>
                    )}
                  </div>
                ))}
              {!(config.tax_slabs || []).some(
                (slab) => slab.tax_year === taxYearForMonth(month),
              ) && (
                <p className="bp-muted">
                  No tax slabs loaded for {taxYearForMonth(month)}. Run the
                  payroll migration.
                </p>
              )}
            </div>
          </article>
        </section>
      )}

      {bonusModal && (
        <Modal
          title={bonusForm.id ? "Edit shared bonus" : "Add shared bonus"}
          onClose={() => setBonusModal(false)}
        >
          <form className="pm-modal-form" onSubmit={saveBonus}>
            <label>
              Bonus name
              <input
                required
                value={bonusForm.name}
                onChange={(event) =>
                  setBonusForm({ ...bonusForm, name: event.target.value })
                }
              />
            </label>
            <label>
              Category
              <input
                required
                value={bonusForm.category}
                onChange={(event) =>
                  setBonusForm({ ...bonusForm, category: event.target.value })
                }
              />
            </label>
            <label>
              Amount
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={bonusForm.amount}
                onChange={(event) =>
                  setBonusForm({ ...bonusForm, amount: event.target.value })
                }
              />
            </label>
            <label className="pm-taxable-check">
              <input
                type="checkbox"
                checked={bonusForm.is_taxable}
                onChange={(event) =>
                  setBonusForm({
                    ...bonusForm,
                    is_taxable: event.target.checked,
                  })
                }
              />{" "}
              Taxable by default
            </label>
            <button type="submit" disabled={busy}>
              Save bonus
            </button>
          </form>
        </Modal>
      )}

      {taxModal && (
        <Modal
          title="Tax slab configuration"
          onClose={() => setTaxModal(false)}
        >
          <form className="pm-modal-form" onSubmit={saveTax}>
            <label>
              Tax year
              <input
                required
                pattern="[0-9]{4}-[0-9]{2}"
                placeholder="2026-27"
                value={taxForm.tax_year}
                onChange={(event) =>
                  setTaxForm({ ...taxForm, tax_year: event.target.value })
                }
              />
            </label>
            <label>
              Annual lower limit
              <input
                required
                type="number"
                min="0"
                step="1"
                value={taxForm.annual_lower_limit}
                onChange={(event) =>
                  setTaxForm({
                    ...taxForm,
                    annual_lower_limit: event.target.value,
                  })
                }
              />
            </label>
            <label>
              Annual upper limit (blank for no upper limit)
              <input
                type="number"
                min="0"
                step="1"
                value={taxForm.annual_upper_limit}
                onChange={(event) =>
                  setTaxForm({
                    ...taxForm,
                    annual_upper_limit: event.target.value,
                  })
                }
              />
            </label>
            <label>
              Base tax
              <input
                required
                type="number"
                min="0"
                step="1"
                value={taxForm.base_tax}
                onChange={(event) =>
                  setTaxForm({ ...taxForm, base_tax: event.target.value })
                }
              />
            </label>
            <label>
              Marginal rate (%)
              <input
                required
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={taxForm.marginal_rate}
                onChange={(event) =>
                  setTaxForm({ ...taxForm, marginal_rate: event.target.value })
                }
              />
            </label>
            <button type="submit" disabled={busy}>
              Save tax slab
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
