import { BarChart3,House } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/authContext";
import MobileMenuButton from "./MobileMenuButton";
import "./TopBar.css";

export default function TopBar({
  onOpenMobileMenu,
  isMobileMenuOpen = false,
}) {
  const { user } = useAuth();
  const canViewBudget = ["developer", "admin", "manager"].includes(user?.role);

  return (
    <header className="pl-topbar">
      <MobileMenuButton
        onClick={onOpenMobileMenu}
        isOpen={isMobileMenuOpen}
      />

      {canViewBudget && (
        <div className="pl-header-actions">
          <Link
            className="pl-budget-link"
            to="/admin2/budget-performance"
            aria-label="Open Budget and Performance"
          >
            <BarChart3 size={18} aria-hidden="true" />
            <span>Budget &amp; Performance</span>
            
          </Link>
            <Link
            className="pl-budget-link"
            to="/"
            aria-label="Open Budget and Performance"
          >
            <House size={18} aria-hidden="true" />
            <span>Home</span>
            
          </Link>
        </div>
      )}
    </header>
  );
}
