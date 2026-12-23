import { BarChart3, House, Moon, ShieldCheck, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/authContext";
import MobileMenuButton from "./MobileMenuButton";
import "./TopBar.css";

export default function TopBar({
  onOpenMobileMenu,
  isMobileMenuOpen = false,
  theme = "light",
  onToggleTheme,
}) {
  const { user } = useAuth();
  const canViewBudget = ["developer", "admin", "manager"].includes(user?.role);
  const isDeveloper = user?.role === "developer";
  const isDark = theme === "dark";

  return (
    <header className="pl-topbar">
      <MobileMenuButton
        onClick={onOpenMobileMenu}
        isOpen={isMobileMenuOpen}
      />

      <div className="pl-header-actions">
        <Link className="pl-budget-link" to="/" aria-label="Home" title="Home">
          <House size={18} aria-hidden="true" />
          <span>Home</span>
        </Link>

        {isDeveloper && (
          <Link
            className="pl-budget-link pl-access-link"
            to="/admin2/access-management"
            aria-label="Open Access Management"
            title="Access Management"
          >
            <ShieldCheck size={18} aria-hidden="true" />
            <span>Access Management</span>
          </Link>
        )}

        {canViewBudget && (
          <Link
            className="pl-budget-link"
            to="/admin2/budget-performance"
            aria-label="Open Budget and Performance"
            title="Budget & Performance"
          >
            <BarChart3 size={18} aria-hidden="true" />
            <span>Budget &amp; Performance</span>
          </Link>
        )}

        <button
          className="pl-theme-toggle"
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
          aria-pressed={isDark}
          title={isDark ? "Switch to light theme" : "Switch to dark theme"}
        >
          {isDark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}
