import React from "react";
import { Home } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/authContext";
import MobileMenuButton from "./MobileMenuButton";
import ProfileLink from "./ProfileLink";
import " ./TopBar.css".trim();

const ROLE_LABELS = {
  developer: "Developer",
  admin: "Administrator",
  manager: "Manager",
  staff: "Staff",
};

export default function TopBar({
  onOpenMobileMenu,
  isMobileMenuOpen = false,
  searchPlaceholder = "Search...",
}) {
  const { user } = useAuth();
  const name = user?.full_name || user?.name || user?.email || "Account";
  const role = ROLE_LABELS[user?.role] || "Account";

  return (
    <header className="pl-topbar">
      <MobileMenuButton
        onClick={onOpenMobileMenu}
        isOpen={isMobileMenuOpen}
      />

      <div className="pl-header-actions">
        <Link
          className="pl-dashboard-link"
          to="/admin2"
          aria-label="Go to dashboard"
          title="Dashboard"
        >
          <Home size={19} aria-hidden="true" />
        </Link>
        <ProfileLink user={user} name={name} role={role} />
      </div>
    </header>
  );
}