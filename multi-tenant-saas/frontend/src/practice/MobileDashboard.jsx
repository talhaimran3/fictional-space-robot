import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight, CalendarDays, Clock3, MapPin, RefreshCw, Users,
  ClipboardList, UserPlus, CalendarPlus, Building2, House, UserRound,
} from "lucide-react";
import { useAuth } from "../context/authContext";
import apiClient from "../api/client";

const time = (value) => new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const dateLabel = (value) => new Date(value).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
const hours = (start, end) => Math.max(0, (new Date(end)-new Date(start))/3600000).toFixed(1);

const QUICK_ACCESS = [
  { title: "My schedule", description: "View your rota", icon: CalendarDays, path: "/admin2/my-schedule" },
  { title: "My hours", description: "Attendance and hours", icon: Clock3, path: "/admin2/timesheets" },
  { title: "Team", description: "People and team rota", icon: Users, path: "/admin2/team" },
  { title: "Timesheets", description: "Review working hours", icon: ClipboardList, path: "/admin2/timesheets", managementOnly: true },
];

export default function MobileDashboard() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiClient.get("/attendance/all");
      setRecords(response.data?.records || []);
    } catch (err) {
      setError(err.response?.data?.error || "Unable to load your shifts. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const shiftSelection = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const ownId = user?.id || user?.userId;
    const valid = records
      .filter((shift) => !ownId || String(shift.employee_id) === String(ownId))
      .filter((shift) => !["cancelled", "no-show", "no_show"].includes(String(shift.status || "").toLowerCase()))
      .sort((a,b) => new Date(a.start_time)-new Date(b.start_time));
    const today = valid.filter((shift) => new Date(shift.start_time) < startOfTomorrow && new Date(shift.end_time) > startOfToday);
    if (today.length) return { kind: "today", shifts: today };
    const upcoming = valid.find((shift) => new Date(shift.start_time) >= startOfTomorrow);
    return upcoming ? { kind: "upcoming", shifts: [upcoming] } : { kind: "none", shifts: [] };
  }, [records, user]);

  const role = user?.role || "staff";
  const roleLabel = role === "developer" ? "Developer" : role === "admin" ? "Administrator" : role === "manager" ? "Manager" : "Staff";
  const firstName = (user?.full_name || user?.name || "there").split(" ")[0];
  const isStaff = role === "staff";
  const isManager = role === "manager";
  const isAdmin = role === "admin";
  const isDeveloper = role === "developer";

  const actions = isStaff
    ? [{ title: "Clock in / out", description: "Record your working time", icon: Clock3, path: "/admin2/my-schedule" }]
    : isManager
      ? [
          { title: "Create shift", description: "Schedule team coverage", icon: CalendarPlus, path: "/admin2/shifts" },
          { title: "Add employee", description: "View and manage your team", icon: UserPlus, path: "/admin2/people" },
          { title: "Review timesheets", description: "Check recorded hours", icon: ClipboardList, path: "/admin2/timesheets" },
        ]
      : isAdmin
        ? [
            { title: "Add employee", description: "Manage organisation staff", icon: UserPlus, path: "/admin2/people" },
            { title: "Manage projects", description: "Open organisation settings", icon: Building2, path: "/admin2/organizations" },
            { title: "Review timesheets", description: "Review organisation hours", icon: ClipboardList, path: "/admin2/timesheets" },
          ]
        : [
            { title: "Manage organisations", description: "View organisation setup", icon: Building2, path: "/admin2/organizations" },
            { title: "Manage people", description: "View users and teams", icon: UserPlus, path: "/admin2/people" },
            { title: "View timesheets", description: "Review working hours", icon: ClipboardList, path: "/admin2/timesheets" },
          ];

  const accessItems = QUICK_ACCESS.filter((item) => !item.managementOnly || !isStaff);

  return (
    <main className="sp-mobile-home">
      <header className="sp-mobile-home-heading">
        <div>
          <span className="sp-mobile-home-eyebrow">SHIFTPULSE</span>
          <h1>Good {new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, {firstName}</h1>
          <p>{dateLabel(new Date())}</p>
        </div>
        <span className="sp-mobile-role-pill">{roleLabel}</span>
      </header>

      <section className="sp-mobile-shift-panel">
        <div className="sp-mobile-panel-heading">
          <span className="sp-mobile-panel-icon"><CalendarDays size={18}/></span>
          <div>
            <span className="sp-mobile-panel-eyebrow">YOUR SCHEDULE</span>
            <h2>{shiftSelection.kind === "today" ? "Today's shift" : shiftSelection.kind === "upcoming" ? "Your upcoming shift" : "Your schedule"}</h2>
          </div>
          <button type="button" className="sp-mobile-refresh" onClick={load} disabled={loading} aria-label="Refresh shifts"><RefreshCw size={17}/></button>
        </div>

        {loading ? <div className="sp-mobile-shift-message">Loading your shifts…</div> :
          error ? <div className="sp-mobile-shift-message sp-mobile-shift-error">{error}</div> :
          shiftSelection.kind === "none" ? (
            <div className="sp-mobile-no-shifts"><CalendarDays size={27}/><strong>No shifts available</strong><span>You don't have any upcoming shifts scheduled.</span></div>
          ) : (
            <div className="sp-mobile-shift-list">
              {shiftSelection.shifts.map((shift) => (
                <article className="sp-mobile-shift-item" key={shift.id}>
                  <div className="sp-mobile-shift-date"><strong>{new Date(shift.start_time).toLocaleDateString([], { day: "2-digit" })}</strong><span>{new Date(shift.start_time).toLocaleDateString([], { month: "short" })}</span></div>
                  <div className="sp-mobile-shift-details">
                    <strong>{shift.name || "Scheduled shift"}</strong>
                    <span><Clock3 size={14}/> {time(shift.start_time)} – {time(shift.end_time)}</span>
                    {shift.location && <span><MapPin size={13}/> {shift.location}</span>}
                    <small>{dateLabel(shift.start_time)} · {hours(shift.start_time, shift.end_time)} hours</small>
                  </div>
                  <span className="sp-mobile-shift-status">{shiftSelection.kind === "today" ? "Today" : "Upcoming"}</span>
                </article>
              ))}
            </div>
          )}
        <Link className="sp-mobile-view-schedule" to="/admin2/my-schedule">View full schedule <ArrowUpRight size={15}/></Link>
      </section>

      <section className="sp-mobile-section">
        <div className="sp-mobile-section-heading"><h2>Quick Access</h2></div>
        <div className="sp-mobile-quick-grid">
          {accessItems.map(({ title, description, icon: Icon, path }) => (
            <Link className="sp-mobile-quick-card" to={path} key={title}>
              <span className="sp-mobile-quick-icon"><Icon size={20}/></span>
              <strong>{title}</strong>
              <span>{description}</span>
              <ArrowUpRight className="sp-mobile-quick-arrow" size={16}/>
            </Link>
          ))}
        </div>
      </section>

      <section className="sp-mobile-section sp-mobile-actions-section">
        <div className="sp-mobile-section-heading"><h2>Quick Actions</h2></div>
        <div className="sp-mobile-actions-list">
          {actions.map(({ title, description, icon: Icon, path }) => (
            <Link className="sp-mobile-action" to={path} key={title}>
              <span className="sp-mobile-action-icon"><Icon size={18}/></span>
              <span className="sp-mobile-action-copy"><strong>{title}</strong><small>{description}</small></span>
              <ArrowUpRight size={16}/>
            </Link>
          ))}
        </div>
      </section>

      <nav className="sp-mobile-bottom-nav" aria-label="Mobile navigation">
        <Link className="active" to="/admin2"><House size={19}/><span>Home</span></Link>
        <Link to="/admin2/my-schedule"><CalendarDays size={19}/><span>Schedule</span></Link>
        <Link to="/admin2/team"><Users size={19}/><span>Team</span></Link>
        <Link to="/admin2/profile"><UserRound size={19}/><span>Profile</span></Link>
      </nav>
    </main>
  );
}
