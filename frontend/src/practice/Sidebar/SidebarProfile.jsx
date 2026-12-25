import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { useAuth } from "../../context/authContext";

const ROLE_LABELS = {
  developer: "Developer",
  admin: "Administrator",
  manager: "Manager",
  staff: "Staff",
};

function getInitials(name) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "U";
}

export default function SidebarProfile({ isCollapsed = false, onNavigate }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const name = user?.full_name || user?.name || user?.email || "Account";
  const role = ROLE_LABELS[user?.role] || "Account";
  const imageUrl = user?.profile_image_url;

  useEffect(() => {
    if (!isMenuOpen) return undefined;

    const handlePointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  const handleLogout = () => {
    setIsMenuOpen(false);
    onNavigate?.();
    logout();
    navigate("/login", { replace: true });
  };

  const handleProfileNavigation = () => {
    setIsMenuOpen(false);
    onNavigate?.();
  };

  return (
    <div
      className={`pl-sidebar-footer${isCollapsed ? " is-collapsed" : ""}`}
      ref={menuRef}
    >
      <button
        className="pl-sidebar-account-button"
        type="button"
        onClick={() => setIsMenuOpen((current) => !current)}
        aria-label={`Account menu for ${name}`}
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        title={isCollapsed ? `${name} · ${role}` : undefined}
      >
        <span className="pl-sidebar-avatar" aria-hidden="true">
          {imageUrl ? (
            <img src={imageUrl} alt="" />
          ) : (
            getInitials(name)
          )}
        </span>
        <span className="pl-sidebar-account-copy">
          <strong>{name}</strong>
          <span>{role}</span>
        </span>
        <ChevronDown
          className="pl-sidebar-account-chevron"
          size={16}
          aria-hidden="true"
        />
      </button>

      {isMenuOpen && (
        <div className="pl-sidebar-account-dropdown" role="menu" aria-label="Account actions">
          <div className="pl-sidebar-account-menu-heading">
            <strong>{name}</strong>
            <span>{role}</span>
          </div>
          <Link
            to="/admin2/profile"
            role="menuitem"
            onClick={handleProfileNavigation}
          >
            <UserRound size={15} aria-hidden="true" />
            Profile
          </Link>
          <button type="button" role="menuitem" onClick={handleLogout}>
            <LogOut size={15} aria-hidden="true" />
            Logout
          </button>
        </div>
      )}
    </div>
  );
}
