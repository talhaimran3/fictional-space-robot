import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, RefreshCw, Search, Users } from "lucide-react";
import apiClient from "../api/client";
import { useAuth } from "../context/authContext";
import "./Team.css";

const formatTime = (value) => new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const formatDate = (value) => new Date(value).toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const startOfWeek = (date) => {
  const result = startOfDay(date);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
};

export default function Team() {
  const { user } = useAuth();
  const [members, setMembers] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [period, setPeriod] = useState("today");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiClient.get("/members/team");
      setMembers(response.data?.members || []);
      setShifts(response.data?.shifts || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load the team. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const visibleMembers = useMemo(() => {
    const now = new Date();
    const todayStart = startOfDay(now);
    const tomorrow = new Date(todayStart);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const weekStart = startOfWeek(now);
    const nextWeek = new Date(weekStart);
    nextWeek.setDate(nextWeek.getDate() + 7);
    const query = search.trim().toLowerCase();

    return members
      .filter((member) => {
        const memberName = String(member.name || "").toLowerCase();
        const orgName = String(member.organization_name || "").toLowerCase();
        return !query || memberName.includes(query) || orgName.includes(query);
      })
      .map((member) => {
        const memberShifts = shifts.filter((shift) => shift.employee_id === member.id);
        const visibleShifts = memberShifts.filter((shift) => {
          const start = new Date(shift.start_time);
          const end = new Date(shift.end_time);
          return period === "today"
            ? start < tomorrow && end > todayStart
            : start < nextWeek && end > weekStart;
        });
        return { ...member, shifts: visibleShifts };
      })
      .filter((member) => period === "week" || member.shifts.length > 0 || search.trim());
  }, [members, shifts, period, search]);

  const isDeveloper = user?.role === "developer";

  return (
    <main className="sp-team-page">
      <header className="sp-team-heading">
        <div>
          <span className="sp-team-eyebrow">SHIFTPULSE</span>
          <h1>Team</h1>
          <p>{isDeveloper ? "People and scheduled shifts across organisations" : "Your organisation's people and rota"}</p>
        </div>
        <button className="sp-team-refresh" type="button" onClick={load} disabled={loading} aria-label="Refresh team"><RefreshCw size={17}/></button>
      </header>

      <div className="sp-team-summary">
        <div className="sp-team-summary-icon"><Users size={21}/></div>
        <div><strong>{members.length}</strong><span>Team members</span></div>
        <div className="sp-team-summary-divider"/>
        <div><strong>{shifts.length}</strong><span>Scheduled shifts</span></div>
      </div>

      <div className="sp-team-toolbar">
        <div className="sp-team-search"><Search size={17}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search team members" aria-label="Search team members"/></div>
        <div className="sp-team-period" role="group" aria-label="Rota period">
          <button type="button" className={period === "today" ? "active" : ""} onClick={() => setPeriod("today")}>Today</button>
          <button type="button" className={period === "week" ? "active" : ""} onClick={() => setPeriod("week")}>This week</button>
        </div>
      </div>

      {error && <div className="sp-team-error" role="alert">{error}</div>}
      {loading ? <div className="sp-team-empty">Loading your team…</div> : visibleMembers.length === 0 ? (
        <div className="sp-team-empty"><Users size={27}/><strong>No team members found</strong><span>Try another search or refresh the page.</span></div>
      ) : (
        <section className="sp-team-list" aria-label="Team members">
          {visibleMembers.map((member) => (
            <article className="sp-team-member" key={member.id}>
              <div className="sp-team-member-head">
                <div className="sp-team-avatar">{String(member.name || "?").split(" ").map((part) => part[0]).slice(0,2).join("").toUpperCase()}</div>
                <div className="sp-team-member-name"><strong>{member.name}</strong><span>{member.role}{isDeveloper && member.organization_name ? " · " + member.organization_name : ""}</span></div>
                <span className="sp-team-shift-count">{member.shifts.length} {member.shifts.length === 1 ? "shift" : "shifts"}</span>
              </div>
              {member.shifts.length ? (
                <div className="sp-team-member-shifts">
                  {member.shifts.map((shift) => (
                    <div className="sp-team-shift" key={shift.id}>
                      <div className="sp-team-shift-date"><CalendarDays size={14}/><span>{formatDate(shift.start_time)}</span></div>
                      <div className="sp-team-shift-info"><strong>{shift.name || "Scheduled shift"}</strong><span><Clock3 size={13}/> {formatTime(shift.start_time)} – {formatTime(shift.end_time)}</span></div>
                    </div>
                  ))}
                </div>
              ) : <p className="sp-team-no-shift">No shifts in this period</p>}
            </article>
          ))}
        </section>
      )}
      <p className="sp-team-footnote">Only names, roles and scheduled shift details are shown here.</p>
    </main>
  );
}
