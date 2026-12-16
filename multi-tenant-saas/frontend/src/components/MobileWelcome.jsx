import React from "react";
import { useAuth } from "../context/authContext";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Check, Moon, Sun, Users } from "lucide-react";
import "./MobileWelcome.css";

export default function MobileWelcome() {
  const { isAuthenticated } = useAuth();
  const [theme, setTheme] = React.useState(() => localStorage.getItem("shiftpulse-theme") || "light");
  const isDark = theme === "dark";

  return (
    <main className="sp-mobile-welcome" data-theme={theme}>
      <div className="sp-mobile-welcome-inner">
        <header className="sp-mobile-welcome-header">
          <Link to="/" className="sp-mobile-brand" aria-label="ShiftPulse home">
            <span className="sp-mobile-brand-mark"><CalendarDays size={21} /></span>
            <span>ShiftPulse</span>
          </Link>

          <button
            type="button"
            className="sp-mobile-theme-toggle"
            onClick={() => {
              const nextTheme = isDark ? "light" : "dark";
              localStorage.setItem("shiftpulse-theme", nextTheme);
              setTheme(nextTheme);
            }}
            aria-label={isDark ? "Switch to light preview" : "Switch to dark preview"}
            title={isDark ? "Switch to light preview" : "Switch to dark preview"}
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
            <span>{isDark ? "Light" : "Dark"}</span>
          </button>
        </header>

        <section className="sp-mobile-welcome-hero">
          <div className="sp-mobile-welcome-copy">
            <span className="sp-mobile-welcome-eyebrow">WORK, IN SYNC</span>
            <h1>Your workday,<br /><span>under control.</span></h1>
            <p>Shifts, schedules and your team — all together in one simple place.</p>
          </div>

          <div className="sp-mobile-preview-art" aria-label="Shift schedule preview">
            <div className="sp-mobile-orbit sp-mobile-orbit-one" />
            <div className="sp-mobile-orbit sp-mobile-orbit-two" />
            <div className="sp-mobile-schedule-card">
              <div className="sp-mobile-schedule-top">
                <span className="sp-mobile-schedule-icon"><CalendarDays size={17} /></span>
                <span className="sp-mobile-schedule-label">MY SCHEDULE</span>
                <span className="sp-mobile-schedule-status"><Check size={12} /> Ready</span>
              </div>
              <div className="sp-mobile-schedule-date">Monday, 15 December</div>
              <div className="sp-mobile-schedule-shift">
                <div><strong>09:00</strong><span>Start</span></div>
                <div className="sp-mobile-shift-line"><i /></div>
                <div><strong>17:00</strong><span>Finish</span></div>
              </div>
              <div className="sp-mobile-schedule-footer">
                <span><Users size={14} /> Team shift</span>
                <span>8 hours</span>
              </div>
            </div>
            <div className="sp-mobile-floating-chip"><span /> Your week, organised</div>
          </div>
        </section>

        <section className="sp-mobile-welcome-actions">
          {isAuthenticated ? (
            <Link to="/admin2" className="sp-mobile-primary-action">
              Back to dashboard <ArrowRight size={18} />
            </Link>
          ) : (
            <>
              <Link to="/register" className="sp-mobile-primary-action">
                Join your organisation <ArrowRight size={18} />
              </Link>
              <Link to="/login" className="sp-mobile-secondary-action">Sign in to ShiftPulse</Link>
            </>
          )}
          <p className="sp-mobile-welcome-footnote">A simpler way to manage work.</p>
        </section>
      </div>
    </main>
  );
}
