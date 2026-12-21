import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  FileDown,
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

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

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
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const mainScrollContainer = document.querySelector(".pln-layout-main");
    const previousMainOverflow = mainScrollContainer?.style.overflowY;

    document.body.style.overflow = "hidden";
    if (mainScrollContainer) mainScrollContainer.style.overflowY = "hidden";

    const handleEscape = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onCloseRef.current?.();
    };

    document.addEventListener("keydown", handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      if (mainScrollContainer) {
        mainScrollContainer.style.overflowY = previousMainOverflow || "";
      }
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  return createPortal(
    <div
      className="pm-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current?.();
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
            onClick={() => onCloseRef.current?.()}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </header>
        {children}
      </section>
    </div>,
    document.body
  );
}

function PayrollReviewTabs({ children }) {
  const [activeTab, setActiveTab] = useState("attendance");
  const tabs = [
    ["overview", "Overview"],
    ["attendance", "Attendance"],
    ["wages", "Wages"],
    ["bonuses", "Bonuses"],
    ["adjustments", "Adjustments"],
    ["tax", "Tax"],
    ["approval", "Approval"],
  ];

  return (
    <>
      <nav className="pm-review-tabs" aria-label="Payroll review sections">
        {tabs.map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            className={activeTab === tab ? "active" : ""}
            aria-current={activeTab === tab ? "page" : undefined}
            onClick={() => setActiveTab(tab)}
          >
            {label}
          </button>
        ))}
      </nav>
      {children(activeTab)}
    </>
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
  const [isEditingApproved, setIsEditingApproved] = useState(false);
  const [config, setConfig] = useState({
    bonuses: [],
    tax_slabs: [],
    tax_years: [],
  });
  const [selectedBonuses, setSelectedBonuses] = useState([]);
  const [editingAdjustmentId, setEditingAdjustmentId] = useState("");
  const [selectedBonusEdit, setSelectedBonusEdit] = useState(null);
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
    setSavedPayroll(response.data.payroll || null);
    const snapshot = response.data.payroll?.snapshot;
    setPreview(
      snapshot
        ? { ...response.data.preview, ...snapshot }
        : response.data.preview,
    );
    setSelectedBonuses(
      (response.data.preview?.bonuses || []).map((item) => String(item.bonus_id)),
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

  useEffect(() => {
    setIsEditingApproved(false);
    setEditingAdjustmentId("");
    setSelectedBonusEdit(null);
    setAdjustment({
      adjustment_type: "addition",
      category: "",
      amount: "",
      reason: "",
      notes: "",
      is_taxable: true,
    });
  }, [selectedId, month]);

  const activeBonuses = useMemo(
    () => (config.bonuses || []).filter((bonus) => bonus.is_active),
    [config.bonuses],
  );
  const appliedBonuses = useMemo(
    () => preview?.bonuses || [],
    [preview?.bonuses],
  );
  const monthlyAdjustments = useMemo(
    () => preview?.adjustments || [],
    [preview?.adjustments],
  );
  const isApproved = Boolean(savedPayroll);
  const isLocked = isApproved && !isEditingApproved;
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
        `/payroll/employee/${encodeURIComponent(selectedId)}/${month}/rate`,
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

  const resetAdjustment = () => {
    setAdjustment({ adjustment_type: "addition", category: "", amount: "", reason: "", notes: "", is_taxable: true });
    setEditingAdjustmentId("");
  };

  const saveAdjustment = async (event) => {
    event.preventDefault();
    const wasEditing = Boolean(editingAdjustmentId);
    setBusy(true); setError(""); setNotice("");
    try {
      if (wasEditing) await apiClient.put(`/payroll/adjustments/${encodeURIComponent(editingAdjustmentId)}`, adjustment);
      else await apiClient.post(`/payroll/employee/${encodeURIComponent(selectedId)}/${month}/adjustments`, adjustment);
      resetAdjustment();
      await reloadCurrent();
      setNotice(wasEditing ? "Payroll adjustment updated." : "Payroll adjustment added.");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Unable to save adjustment.");
    } finally { setBusy(false); }
  };

  const editAdjustment = (item) => {
    setAdjustment({ adjustment_type: item.adjustment_type, category: item.category, amount: String(item.amount), reason: item.reason, notes: item.notes || "", is_taxable: Boolean(item.is_taxable) });
    setEditingAdjustmentId(item.id);
  };

  const removeAdjustment = async (id) => {
    if (!window.confirm("Remove this monthly adjustment?")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiClient.delete(`/payroll/adjustments/${encodeURIComponent(id)}`);
      if (editingAdjustmentId === id) resetAdjustment();
      await reloadCurrent();
      setNotice("Adjustment removed from this month.");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Unable to remove adjustment.");
    } finally { setBusy(false); }
  };

  const openEmployeeBonusEdit = (item) => setSelectedBonusEdit({ id: item.id, name: item.name, amount: String(item.amount) });

  const saveEmployeeBonusAmount = async (event) => {
    event.preventDefault();
    const amount = Number(selectedBonusEdit?.amount);
    if (!selectedBonusEdit || !Number.isFinite(amount) || amount < 0) { setError("Enter a valid non-negative bonus amount."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await apiClient.put(`/payroll/employee/${encodeURIComponent(selectedId)}/${month}/bonuses/${encodeURIComponent(selectedBonusEdit.id)}`, { amount });
      setSelectedBonusEdit(null);
      await reloadCurrent();
      setNotice("Bonus amount updated for this employee and month.");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Unable to update this bonus.");
    } finally { setBusy(false); }
  };

  const removeEmployeeBonus = async (selectionId) => {
    if (!window.confirm("Remove this bonus from this employee monthly payroll?")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiClient.delete(`/payroll/employee/${encodeURIComponent(selectedId)}/${month}/bonuses/${encodeURIComponent(selectionId)}`);
      await reloadCurrent();
      setNotice("Bonus removed from this month payroll.");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Unable to remove this bonus.");
    } finally { setBusy(false); }
  };

  const downloadSalarySlip = () => {
    if (!preview) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      setError("Allow pop-ups to generate the salary slip PDF.");
      return;
    }

    const money = (value) =>
      new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "GBP",
      }).format(Number(value || 0));
    const employeeName = escapeHtml(preview.employee?.full_name || "Employee");
    const bonusRows = (preview.bonuses || [])
      .map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${money(item.amount)}</td></tr>`)
      .join("");
    const adjustmentRows = (preview.adjustments || [])
      .map((item) => `<tr><td>${escapeHtml(item.category)} — ${escapeHtml(item.reason || item.adjustment_type)}</td><td>${money(item.amount)}</td></tr>`)
      .join("");
    const deductionsAndTax =
      Number(preview.deductions_total || 0) + Number(preview.income_tax || 0);

    printWindow.onload = () => {
      printWindow.focus();
      printWindow.print();
    };
    printWindow.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Salary slip - ${employeeName} - ${escapeHtml(month)}</title>
          <style>
            * { box-sizing: border-box; }
            body { margin: 0; padding: 36px; color: #26364c; font: 14px Arial, sans-serif; }
            .slip { max-width: 760px; margin: 0 auto; }
            header { display: flex; justify-content: space-between; gap: 20px; padding-bottom: 22px; border-bottom: 2px solid #2563eb; }
            h1 { margin: 0 0 6px; font-size: 25px; }
            p { margin: 4px 0; color: #64748b; }
            .status { align-self: flex-start; padding: 7px 11px; border-radius: 20px; background: #eff6ff; color: #1d4ed8; font-weight: 700; }
            h2 { margin: 25px 0 10px; font-size: 15px; }
            table { width: 100%; border-collapse: collapse; }
            td { padding: 10px 8px; border-bottom: 1px solid #e5eaf1; }
            td:last-child { text-align: right; font-weight: 600; white-space: nowrap; }
            .total td { font-weight: 700; background: #f8fafc; }
            .take-home { margin-top: 22px; padding: 18px; border-radius: 10px; background: #eff6ff; }
            .take-home span { display: block; color: #475569; font-size: 12px; }
            .take-home strong { display: block; margin-top: 5px; color: #1d4ed8; font-size: 27px; }
            footer { margin-top: 30px; color: #94a3b8; font-size: 11px; text-align: center; }
            @media print { body { padding: 0; } .slip { max-width: none; } }
          </style>
        </head>
        <body>
          <main class="slip">
            <header>
              <div>
                <h1>Salary slip</h1>
                <p>${employeeName}</p>
                <p>Pay period: ${escapeHtml(month)}</p>
                <p>Tax year: ${escapeHtml(preview.tax_year || "—")}</p>
              </div>
              <span class="status">${savedPayroll ? "Approved" : "Pending approval"}</span>
            </header>
            <h2>Earnings</h2>
            <table>
              <tr><td>Hourly wages</td><td>${money(preview.current_month_wages)}</td></tr>
              <tr><td>Bonuses</td><td>${money(preview.bonuses_total)}</td></tr>
              <tr><td>Other additions</td><td>${money(preview.additions_total)}</td></tr>
              <tr class="total"><td>Gross earnings</td><td>${money(preview.gross_earnings)}</td></tr>
            </table>
            <h2>Deductions</h2>
            <table>
              <tr><td>Salary deductions</td><td>${money(preview.deductions_total)}</td></tr>
              <tr><td>Income tax</td><td>${money(preview.income_tax)}</td></tr>
              <tr class="total"><td>Total deductions and tax</td><td>${money(deductionsAndTax)}</td></tr>
            </table>
            ${bonusRows ? `<h2>Bonus details</h2><table>${bonusRows}</table>` : ""}
            ${adjustmentRows ? `<h2>Adjustment details</h2><table>${adjustmentRows}</table>` : ""}
            <h2>Payroll details</h2>
            <table>
              <tr><td>Hours worked</td><td>${escapeHtml(preview.hours_worked ?? "—")}</td></tr>
              <tr><td>Hourly rate</td><td>${money(preview.hourly_rate)}</td></tr>
            </table>
            <section class="take-home">
              <span>Take-home pay</span>
              <strong>${money(preview.final_take_home)}</strong>
            </section>
            <footer>Generated from ShiftPulse payroll records.</footer>
          </main>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const approvePayroll = async () => {
    if (!window.confirm("Approve this employee payroll for the selected month? Completed attendance records will also be approved and this month calculation will be locked.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiClient.post(`/payroll/employee/${selectedId}/${month}/approve`);
      await reloadCurrent();
      setNotice("Payroll approved and locked.");
    } catch (requestError) {
      setError(requestError.response?.data?.error || "Unable to approve payroll.");
    } finally { setBusy(false); }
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
        <div className={`pm-workspace${embedded && preview ? " pm-desk-active" : ""}`}>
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
                    </span>
                  </button>
                ))
              )}
            </aside>
          )}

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
                      {month} · Tax year {preview.tax_year}
                    </p>
                  </div>
                  <span className={savedPayroll ? "pm-review-status approved" : "pm-review-status"}>
                    {savedPayroll ? "Approved" : "Pending review"}
                  </span>
                </div>
                {savedPayroll && (
                  <div className="pm-lock-note">
                    <CheckCircle2 size={16} />
                    {isEditingApproved
                      ? "Approved payroll edit mode is on. Every saved change recalculates and updates this approved r                <PayrollReviewTabs>
                  {(activeReviewTab) => (
                    <>
                              </nav>
                    
                                    {activeReviewTab === "overview" && (
                                      <div className="pm-tab-panel">
                                      <article className="pm-card">
                                        <h4>Earnings &amp; deductions</h4>
                                        {line(
                                          "Current month earned wages",
                                          preview.current_month_wages,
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
                                      </div>
                                    )}
                                    {activeReviewTab === "attendance" && (
                                      <div className="pm-tab-panel">
                                        <article className="pm-card">
                                          <h4>Attendance summary</h4>
                                          {line("Approved / reviewable shifts", preview.completed_shifts)}
                                          {line("Manual attendance records", preview.completed_manual_records)}
                                          {line("Hours worked", preview.hours_worked)}
                                        </article>
                                      </div>
                                    )}
                                    {activeReviewTab === "wages" && (
                                      <div className="pm-tab-panel">
                                        <article className="pm-card">
                                          <h4>Hourly wages</h4>
                                          {line("Current month earned wages", preview.current_month_wages)}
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
                                      </div>
                                    )}
                                    {activeReviewTab === "tax" && (
                                      <div className="pm-tab-panel">
                                      <article className="pm-card" id="pm-desk-tax">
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
                                    )}
                    
                                    {activeReviewTab === "approval" && (
                                      <div className="pm-tab-panel pm-approval-panel">
                                        <div className="pm-card">
                                          <h4>Approval status</h4>
                                          <div className="pm-line">
                                            <span>Status</span>
                                            <strong>{savedPayroll ? "Approved" : "Pending review"}</strong>
                                          </div>
                                          <div className="pm-line">
                                            <span>Tax year</span>
                                            <strong>{preview.tax_year}</strong>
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
                                        </div>
                                      </div>
                                    )}
                    
                                    {activeReviewTab === "bonuses" && (
                                      <div className="pm-tab-panel">
                                    <div className="pm-card pm-editor-card" id="pm-desk-bonuses">
                                      <div className="pm-card-title"><div>
                                        <h4>Bonuses for this month</h4>
                                        <p>Select from the shared catalogue, then save the selection. The amount can be adjusted for this employee and month only.</p>
                                      </div></div>
                                      {activeBonuses.length ? (
                                        <div className="pm-check-list">
                                          {activeBonuses.map((bonus) => {
                                            const bonusId = String(bonus.id);
                                            return (
                                              <label key={bonusId}>
                                                <input type="checkbox" disabled={isLocked || busy} checked={selectedBonuses.includes(bonusId)}
                                                  onChange={(event) => setSelectedBonuses((current) => event.target.checked ? (current.includes(bonusId) ? current : [...current, bonusId]) : current.filter((id) => id !== bonusId))}
                                                />
                                                <span><strong>{bonus.name}</strong><small>{bonus.category} · {fmt(bonus.amount)} · {bonus.is_taxable ? "Taxable" : "Non-taxable"}</small></span>
                                              </label>
                                            );
                                          })}
                                        </div>
                                      ) : <p className="bp-muted">No active shared bonuses configured.</p>}
                                      {!isLocked && <button type="button" className="pm-secondary-button" disabled={busy} onClick={saveBonusSelection}>Save selected bonuses</button>}
                                      {appliedBonuses.length > 0 && (
                                        <div className="pm-adjustment-list pm-selected-bonuses">
                                          <strong className="pm-selected-bonus-heading">Applied to this month payroll</strong>
                                          {appliedBonuses.map((item) => (
                                            <div key={item.id}>
                                              <span><strong>{item.name}</strong><small>{item.is_taxable ? "Taxable" : "Non-taxable"} · {month}</small></span>
                                              <strong>{fmt(item.amount)}</strong>
                                              {!isLocked && <>
                                                <button type="button" className="pm-icon-button" onClick={() => openEmployeeBonusEdit(item)} aria-label="Edit bonus amount" disabled={busy}><Pencil size={14} /></button>
                                                <button type="button" className="pm-icon-button danger" onClick={() => removeEmployeeBonus(item.id)} aria-label="Remove bonus" disabled={busy}><Trash2 size={14} /></button>
                                              </>}
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                      </div>
                                    )}
                    
                                    {activeReviewTab === "adjustments" && (
                                      <div className="pm-tab-panel">
                                    <div
                                      className="pm-card pm-editor-card"
                                      id="pm-desk-adjustments"
                                    >
                                      <h4>Monthly additions, deductions &amp; salary docks</h4>
                                      <p>
                                        These entries apply only to {month}; they do not carry into
                                        another month.
                                      </p>
                                      {!isLocked && (
                                        <form
                                          className="pm-adjustment-form"
                                          onSubmit={saveAdjustment}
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
                                            {busy ? "Saving…" : editingAdjustmentId ? "Save changes" : "Add entry"}
                                          </button>
                                          {editingAdjustmentId && <button type="button" className="pm-secondary-button" onClick={resetAdjustment} disabled={busy}>Cancel edit</button>}
                                        </form>
                                      )}
                                      <div className="pm-adjustment-list">
                                        {monthlyAdjustments.map((item) => (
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
                                            {!isLocked && <>
                                              <button type="button" className="pm-icon-button" onClick={() => editAdjustment(item)} aria-label="Edit adjustment" disabled={busy}><Pencil size={14} /></button>
                                              <button type="button" className="pm-icon-button danger" onClick={() => removeAdjustment(item.id)} aria-label="Remove adjustment" disabled={busy}><Trash2 size={14} /></button>
                                            </>}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                      </div>
                                    )}
                    
                    
                    </>
                  )}
                </PayrollReviewTabs>

all>
                            {item.adjustment_type} · {item.reason}
                            {item.notes ? ` · ${item.notes}` : ""} ·{" "}
                            {item.is_taxable ? "Taxable" : "Non-taxable"}
                          </small>
                        </span>
                        <strong>{fmt(item.amount)}</strong>
                        {!isLocked && <>
                          <button type="button" className="pm-icon-button" onClick={() => editAdjustment(item)} aria-label="Edit adjustment" disabled={busy}><Pencil size={14} /></button>
                          <button type="button" className="pm-icon-button danger" onClick={() => removeAdjustment(item.id)} aria-label="Remove adjustment" disabled={busy}><Trash2 size={14} /></button>
                        </>}
                      </div>
                    ))}
                  </div>
                </div>
                  </div>
                )}

                <footer className="pm-approval-footer" id="pm-desk-approval">
                  {savedPayroll ? (
                    <>
                      <div>
                        <strong>Payroll approved</strong>
                        <small>
                          Approved on {savedPayroll.approved_at ? new Date(savedPayroll.approved_at).toLocaleDateString() : "this month"}.
                          {isEditingApproved
                            ? " Changes are saved to this approved payroll and its totals are recalculated."
                            : " The approved calculation is read-only until editing is enabled."}
                        </small>
                      </div>
                      <div className="pm-approval-actions">
                      <button type="button" className="pm-salary-slip-button" onClick={downloadSalarySlip} aria-label="Generate salary slip PDF">
                        <FileDown size={15} /> Salary slip PDF
                      </button>
                      <button
                        type="button"
                        className={isEditingApproved ? "pm-secondary-button" : ""}
                        disabled={busy}
                        onClick={() => {
                          if (isEditingApproved) {
                            resetAdjustment();
                            setSelectedBonusEdit(null);
                            setIsEditingApproved(false);
                          } else {
                            setIsEditingApproved(true);
                          }
                        }}
                      >
                        {isEditingApproved ? "Finish editing" : "Edit approved payroll"}
                      </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div><strong>Ready for approval?</strong><small>{monthHasEnded ? "Approving will approve completed attendance and lock this month calculation." : "Approval becomes available after the month has ended."}</small></div>
                      <div className="pm-approval-actions">
                        <button type="button" className="pm-salary-slip-button" onClick={downloadSalarySlip} aria-label="Generate salary slip PDF">
                          <FileDown size={15} /> Salary slip PDF
                        </button>
                        <button type="button" disabled={busy || !monthHasEnded || !preview.can_approve} onClick={approvePayroll}>{busy ? "Approving…" : "Approve"}</button>
                      </div>
                    </>
                  )}
                </footer>
              </>
            )}
          </div>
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

      {selectedBonusEdit && (
        <Modal title={`Edit ${selectedBonusEdit.name} for ${month}`} onClose={() => setSelectedBonusEdit(null)}>
          <form className="pm-modal-form" onSubmit={saveEmployeeBonusAmount}>
            <label>Bonus amount for this employee and month
              <input required type="number" min="0" step="0.01" value={selectedBonusEdit.amount} onChange={(event) => setSelectedBonusEdit({ ...selectedBonusEdit, amount: event.target.value })} />
            </label>
            <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save amount"}</button>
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
