import { useEffect, useMemo, useState } from "react";
import {
  Search,
  ShieldCheck,
  Users,
  Building2,
  UserRound,
  X,
  Save,
} from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/authContext";
import "./AccessManagement.css";

const MODULES = [
  "Dashboard",
  "People",
  "Shifts",
  "Attendance",
  "Timesheets",
  "Payroll",
  "Organisation settings",
  "User access",
];
const LEVELS = ["No access", "View only", "View / Edit", "Full control"];

const defaultsForRole = (role) => {
  const defaults = {
    Dashboard: "View only",
    People:
      role === "admin" || role === "manager" ? "View / Edit" : "No access",
    Shifts: role === "staff" ? "View only" : "Full control",
    Attendance: role === "staff" ? "View only" : "View / Edit",
    Timesheets: role === "staff" ? "View only" : "View / Edit",
    Payroll: role === "admin" ? "Full control" : "No access",
    "Organisation settings": role === "admin" ? "View / Edit" : "No access",
    "User access": role === "admin" ? "View / Edit" : "No access",
  };
  return defaults;
};

const getInitials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

export default function AccessManagement() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [organization, setOrganization] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [permissions, setPermissions] = useState({});
  const [savedPreview, setSavedPreview] = useState(false);

  useEffect(() => {
    let active = true;
    const loadUsers = async () => {
      try {
        const response = await apiClient.get("/employees/all");
        if (active) setUsers(response.data.employees || []);
      } catch (requestError) {
        if (active)
          setError(
            requestError.response?.data?.message || "Unable to load users.",
          );
      } finally {
        if (active) setLoading(false);
      }
    };
    loadUsers();
    return () => {
      active = false;
    };
  }, []);

  const organizations = useMemo(() => {
    const unique = new Map();
    users.forEach((person) => {
      if (person.organization?.id)
        unique.set(person.organization.id, person.organization.name);
    });
    return Array.from(unique, ([id, name]) => ({ id, name }));
  }, [users]);

  const filteredUsers = useMemo(
    () =>
      users.filter((person) => {
        const matchesOrganization =
          organization === "all" || person.organization_id === organization;
        const matchesRole = roleFilter === "all" || person.role === roleFilter;
        const term = search.trim().toLowerCase();
        const matchesSearch =
          !term ||
          person.full_name?.toLowerCase().includes(term) ||
          person.email?.toLowerCase().includes(term);
        return matchesOrganization && matchesRole && matchesSearch;
      }),
    [users, organization, roleFilter, search],
  );

  const openEditor = (person) => {
    setSelectedUser(person);
    setPermissions(defaultsForRole(person.role));
    setSavedPreview(false);
  };

  const updatePermission = (module, level) => {
    setPermissions((current) => ({ ...current, [module]: level }));
    setSavedPreview(false);
  };

  const savePreview = () => {
    setSavedPreview(true);
    setSelectedUser(null);
  };

  if (user?.role !== "developer")
    return (
      <div className="am-page">
        <div className="am-message am-error">
          Developer access is required to view this page.
        </div>
      </div>
    );

  return (
    <section className="am-page">
      <div className="am-heading">
        <div>
          <h1>Access Management</h1>
          <p>Manage organisation users and their access levels.</p>
        </div>
        <span className="am-developer-tag">
          <ShieldCheck size={15} /> Developer
        </span>
      </div>

      <div className="am-stats">
        <div className="am-stat">
          <Users size={17} />
          <strong>{users.length}</strong>
          <span>Total users</span>
        </div>
        <div className="am-stat">
          <Building2 size={17} />
          <strong>{organizations.length}</strong>
          <span>Organisations</span>
        </div>
        <div className="am-stat">
          <UserRound size={17} />
          <strong>3</strong>
          <span>Roles</span>
        </div>
      </div>

      <div className="am-toolbar">
        <label className="am-search">
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search users..."
          />
        </label>
        <select
          value={organization}
          onChange={(event) => setOrganization(event.target.value)}
          aria-label="Filter by organisation"
        >
          <option value="all">All organisations</option>
          {organizations.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <select
          value={roleFilter}
          onChange={(event) => setRoleFilter(event.target.value)}
          aria-label="Filter by role"
        >
          <option value="all">All roles</option>
          <option value="admin">Admin</option>
          <option value="manager">Manager</option>
          <option value="staff">Staff</option>
        </select>
      </div>

      {error && <div className="am-message am-error">{error}</div>}
      {savedPreview && (
        <div className="am-message">
          Preview updated. These permission choices are not saved to the
          database yet.
        </div>
      )}

      <div className="am-table-wrap">
        <table className="am-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Organisation</th>
              <th>Role</th>
              <th>Access</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="5" className="am-empty">
                  Loading users...
                </td>
              </tr>
            ) : filteredUsers.length ? (
              filteredUsers.map((person) => (
                <tr key={person.id}>
                  <td>
                    <div className="am-user">
                      <span className="am-avatar">
                        {getInitials(person.full_name)}
                      </span>
                      <span>
                        <strong>{person.full_name}</strong>
                        <small>{person.email}</small>
                      </span>
                    </div>
                  </td>
                  <td>{person.organization?.name || "—"}</td>
                  <td>
                    <span className="am-role">{person.role}</span>
                  </td>
                  <td>
                    <span className="am-access-tag">Role defaults</span>
                  </td>
                  <td>
                    <button
                      className="am-edit-button"
                      onClick={() => openEditor(person)}
                    >
                      Edit access
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="5" className="am-empty">
                  No users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="am-mobile-list">
        {loading ? (
          <p className="am-empty">Loading users...</p>
        ) : (
          filteredUsers.map((person) => (
            <article className="am-mobile-user" key={person.id}>
              <div className="am-user">
                <span className="am-avatar">
                  {getInitials(person.full_name)}
                </span>
                <span>
                  <strong>{person.full_name}</strong>
                  <small>{person.email}</small>
                </span>
              </div>
              <div className="am-mobile-meta">
                <span className="am-role">{person.role}</span>
                <span>{person.organization?.name || "No organisation"}</span>
              </div>
              <button
                className="am-edit-button"
                onClick={() => openEditor(person)}
              >
                Edit access
              </button>
            </article>
          ))
        )}
      </div>

      {selectedUser && (
        <div
          className="am-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedUser(null);
          }}
        >
          <section
            className="am-editor"
            role="dialog"
            aria-modal="true"
            aria-labelledby="am-editor-title"
          >
            <header className="am-editor-header">
              <div>
                <h2 id="am-editor-title">{selectedUser.full_name}</h2>
                <p>
                  {selectedUser.role} ·{" "}
                  {selectedUser.organization?.name || "No organisation"}
                </p>
              </div>
              <button
                className="am-icon-button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close"
              >
                <X size={19} />
              </button>
            </header>
            <div className="am-editor-body">
              <div className="am-editor-tools">
                <span>Module permissions</span>
                <select
                  value={selectedUser.role}
                  disabled
                  aria-label="Assigned role"
                >
                  <option>{selectedUser.role}</option>
                </select>
              </div>
              {MODULES.map((module) => (
                <label className="am-permission-row" key={module}>
                  <span>{module}</span>
                  <select
                    value={permissions[module] || "No access"}
                    onChange={(event) =>
                      updatePermission(module, event.target.value)
                    }
                  >
                    {LEVELS.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <p className="am-preview-note">
                Preview only: permission changes are not yet stored or enforced
                by the backend.
              </p>
            </div>
            <footer className="am-editor-footer">
              <button
                className="am-cancel-button"
                onClick={() => setSelectedUser(null)}
              >
                Cancel
              </button>
              <button className="am-save-button" onClick={savePreview}>
                <Save size={15} /> Save preview
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}
