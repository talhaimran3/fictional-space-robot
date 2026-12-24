import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, ShieldCheck, Trash2, Pencil, RefreshCw, X, KeyRound } from "lucide-react";
import { useAuth } from "../context/authContext";
import { useOrganizations } from "../hooks/useOrganizations";
import apiClient from "../api/client";
import "./PlannrPeople.css";

const roles = ["staff", "manager", "admin"];

export default function PlannrPeoples() {
  const { user, token } = useAuth();
  const { organizations } = useOrganizations();
  const isDeveloper = user?.role === "developer";
  const canManage = ["developer", "admin", "manager"].includes(user?.role);
  const [people, setPeople] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", phone: "", role: "staff", password: "", confirm_password: "", hourly_rate: "25", organization_id: user?.organization_id || user?.organizationId || "" });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await apiClient.get("/employees/all", { headers: { Authorization: `Bearer ${token}` } });
      setPeople(response.data?.employees || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.response?.data?.error || "Unable to load staff.");
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => {
    load();
    const handleProfileUpdate = () => load();
    const handleOtherTabProfileUpdate = (event) => {
      if (event.key === "people-profile-updated") load();
    };
    window.addEventListener("people:profile-updated", handleProfileUpdate);
    window.addEventListener("storage", handleOtherTabProfileUpdate);
    return () => {
      window.removeEventListener("people:profile-updated", handleProfileUpdate);
      window.removeEventListener("storage", handleOtherTabProfileUpdate);
    };
  }, [load]);

  const openCreate = () => {
    setForm({ full_name: "", email: "", phone: "", role: "staff", password: "", confirm_password: "", hourly_rate: "25", organization_id: user?.organization_id || user?.organizationId || organizations.find((organization) => organization.status === "active")?.id || "" });
    setModal({ mode: "create" });
  };
  const openEdit = (person) => {
    setForm({ full_name: person.full_name || "", email: person.email || "", phone: person.phone || "", role: person.role || "staff", password: "", confirm_password: "", hourly_rate: String(person.hourly_rate ?? "25"), organization_id: person.organization_id || "" });
    setModal({ mode: "edit", person });
  };
  const openPasswordReset = (person) => {
    setError("");
    setForm({ ...form, password: "", confirm_password: "" });
    setModal({ mode: "password", person });
  };

  const save = async (event) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      if (modal.mode === "password") {
        if (form.password.length < 8 || form.password.length > 128) { setError("Password must be between 8 and 128 characters."); return; }
        if (form.password !== form.confirm_password) { setError("The passwords do not match."); return; }
        await apiClient.put("/employees/admin/" + encodeURIComponent(modal.person.id) + "/password", { password: form.password }, { headers: { Authorization: "Bearer " + token } });
        setModal(null); setForm({ ...form, password: "", confirm_password: "" });
        await load();
        return;
      }
      if (modal.mode === "create") {
        await apiClient.post("/employees/create", {
          organization_id: form.organization_id, name: form.full_name, email: form.email,
          phone: form.phone || null, role: form.role, password: form.password,
          hourly_rate: form.hourly_rate === "" ? null : Number(form.hourly_rate),
        }, { headers: { Authorization: `Bearer ${token}` } });
      } else {
        await apiClient.put(`/employees/update/${encodeURIComponent(modal.person.id)}`, {
          full_name: form.full_name, email: form.email, phone: form.phone,
          role: form.role, organization_id: isDeveloper ? form.organization_id : undefined,
          hourly_rate: form.hourly_rate === "" ? null : Number(form.hourly_rate),
        }, { headers: { Authorization: `Bearer ${token}` } });
      }
      setModal(null); await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.response?.data?.error || "Unable to save this staff member.");
    } finally { setSaving(false); }
  };
  const remove = async (person) => {
    if (!window.confirm(`Delete ${person.full_name || person.email}? This may be blocked when the account has historical records.`)) return;
    try {
      await apiClient.delete(`/employees/delete/${encodeURIComponent(person.id)}`, { headers: { Authorization: `Bearer ${token}` } });
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.response?.data?.error || "Unable to delete this staff member.");
    }
  };

  const filtered = people
    .filter((person) => [person.full_name, person.email, person.role].some((value) => String(value || "").toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) =>
      String(a.full_name || a.email || "").localeCompare(
        String(b.full_name || b.email || ""),
        undefined,
        { sensitivity: "base", numeric: true },
      ),
    );

  return (
    <section className="pp-directory">
      <header className="pp-page-heading">
        <div className="pp-heading-copy"><p className="pp-eyebrow">Workforce</p><div className="pp-title-line"><h1>People</h1><span className="pp-staff-count">{people.length} staff</span></div><p>Manage your team and access.</p></div>
        {canManage && <button type="button" className="pp-primary-button" onClick={openCreate}><Plus size={16}/> Add staff</button>}
      </header>
      <div className="pp-directory-panel">
        <div className="pp-filters">
          <label className="pp-staff-search"><Search size={18}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email or access level…"/></label>
          <button className="pp-outline-button" type="button" onClick={load} disabled={loading}><RefreshCw size={15}/> Refresh</button>
        </div>
        {error && <div className="pp-error" role="alert">{error}</div>}
        <div className="pp-staff-list">
          {loading ? <div className="pp-empty-state">Loading staff…</div> : filtered.map((person) => (
            <article className="pp-live-staff-row" key={person.id}>
              <div className="pp-live-avatar">{person.profile_image_url ? <img src={person.profile_image_url} alt="" /> : (person.full_name || person.email || "U").split(/\s+/).slice(0,2).map((part) => part[0]).join("").toUpperCase()}</div>
              <div className="pp-live-person"><strong>{person.full_name || "Unnamed staff"}</strong><span>{person.email}</span></div><div className="pp-live-meta"><span>{person.phone || "No phone"}</span><span>{person.hourly_rate == null ? "Rate not set" : `${person.hourly_rate}/hr`}</span></div>
              <span className={`pp-live-role pp-live-role--${person.role}`}><ShieldCheck size={13}/> {person.role}</span>
              {canManage && person.role !== "developer" && <div className="pp-live-actions"><button type="button" onClick={() => openEdit(person)} aria-label="Edit staff"><Pencil size={15}/></button><button type="button" onClick={() => remove(person)} aria-label="Delete staff"><Trash2 size={15}/></button>{isDeveloper && <button type="button" onClick={() => openPasswordReset(person)} aria-label="Reset password" title="Reset password"><KeyRound size={15}/></button>}</div>}
            </article>
          ))}
          {!loading && !filtered.length && <div className="pp-empty-state">No staff members found.</div>}
        </div>
      </div>
      {modal && <div className="pp-modal-backdrop" onMouseDown={() => !saving && setModal(null)}>
        <form className="pp-live-modal" onSubmit={save} onMouseDown={(event) => event.stopPropagation()}>
          <header><div><h2>{modal.mode === "create" ? "Add staff member" : modal.mode === "password" ? "Reset user password" : "Edit staff member"}</h2><p>{modal.mode === "password" ? "Set a new sign-in password for " + (modal.person.full_name || modal.person.email) + "." : "Changes apply to this organization’s workforce."}</p></div><button type="button" onClick={() => setModal(null)}><X size={18}/></button></header>
          {modal.mode === "password" ? <>
            <label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required/></label>
            <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={form.confirm_password} onChange={(event) => setForm({ ...form, confirm_password: event.target.value })} required/></label>
            <p className="pp-password-help">The password is stored as a secure hash. It cannot be viewed after saving.</p>
          </> : <>
          <label>Full name<input value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} required/></label>
          <label>Email address<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required/></label>
          <label>Phone number<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })}/></label>
          <label>Access level<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>{(isDeveloper ? [...roles, "developer"] : roles).map((role) => <option key={role} value={role}>{role[0].toUpperCase() + role.slice(1)}</option>)}</select></label>
          <label>Hourly rate<input type="number" min="0" step="0.01" value={form.hourly_rate} onChange={(event) => setForm({ ...form, hourly_rate: event.target.value })}/></label>
          {modal.mode === "create" && <label>Temporary password<input type="password" minLength="8" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required/></label>}
          {isDeveloper && <label>Organization<select value={form.organization_id} onChange={(event) => setForm({ ...form, organization_id: event.target.value })} required><option value="">Select organization</option>{organizations.filter((organization) => organization.status === "active" || (modal.mode === "edit" && organization.id === form.organization_id)).map((organization) => <option value={organization.id} key={organization.id} disabled={organization.status !== "active"}>{organization.name}{organization.status !== "active" ? " (Inactive)" : ""}</option>)}</select>{modal.mode === "edit" && organizations.some((organization) => organization.id === form.organization_id && organization.status !== "active") && <small className="pp-organization-warning">This organization is inactive. Reactivate it before managing this staff account.</small>}</label>}
          </>}
          {error && <div className="pp-error" role="alert">{error}</div>}
          <footer><button type="button" className="pp-outline-button" onClick={() => setModal(null)} disabled={saving}>Cancel</button><button type="submit" className="pp-primary-button" disabled={saving}>{saving ? "Saving…" : modal.mode === "password" ? "Update password" : "Save staff"}</button></footer>
        </form>
      </div>}
    </section>
  );
}
