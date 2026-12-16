import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, MapPin, RefreshCw } from "lucide-react";
import { useAuth } from "../context/authContext";
import apiClient from "../api/client";

const dateKey = (value) => {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
};
const time = (value) => new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const dateLabel = (value) => new Date(value).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
const hours = (start, end) => Math.max(0, (new Date(end)-new Date(start))/3600000).toFixed(1);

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
    const valid = records
      .filter((shift) => !["cancelled", "no-show", "no_show"].includes(String(shift.status || "").toLowerCase()))
      .sort((a,b) => new Date(a.start_time)-new Date(b.start_time));
    const today = valid.filter((shift) => new Date(shift.start_time) < startOfTomorrow && new Date(shift.end_time) > startOfToday);
    if (today.length) return { kind: "today", shifts: today };
    const upcoming = valid.find((shift) => new Date(shift.start_time) >= startOfTomorrow);
    return upcoming ? { kind: "upcoming", shifts: [upcoming] } : { kind: "none", shifts: [] };
  }, [records]);

  const name = user?.full_name || user?.name || "there";
  const role = user?.role === "developer" ? "Developer" : user?.role === "admin" ? "Administrator" : user?.role === "manager" ? "Manager" : "Staff";

  return (
    <main className="sp-mobile-home">
      <header className="sp-mobile-home-heading">
        <div><span className="sp-mobile-home-eyebrow">SHIFTPULSE</span><h1>Hello, {name.split(" ")[0]}</h1><p>{dateLabel(new Date())}</p></div>
        <span className="sp-mobile-role-pill">{role}</span>
      </header>

      <section className="sp-mobile-shift-panel">
        <div className="sp-mobile-panel-heading">
          <span className="sp-mobile-panel-icon"><CalendarDays size={18}/></span>
          <div><span className="sp-mobile-panel-eyebrow">YOUR SCHEDULE</span><h2>{shiftSelection.kind === "today" ? "Today's shift" : shiftSelection.kind === "upcoming" ? "Your upcoming shift" : "Your schedule"}</h2></div>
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
      </section>
      <p className="sp-mobile-home-note">Your shifts and schedule, all in one place.</p>
    </main>
  );
}
