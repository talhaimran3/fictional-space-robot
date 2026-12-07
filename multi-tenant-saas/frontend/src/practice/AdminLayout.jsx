import React, { useCallback, useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar/index.jsx";
import { useAuth } from "../context/authContext";
import "./AdminLayout.css";

const STAFF_PATHS = ["/admin2", "/admin2/timesheets", "/admin2/profile"];

export default function AdminLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const location = useLocation();
  const { user, isAuthenticated, loading } = useAuth();

  const closeMobileMenu = useCallback(() => setIsMobileMenuOpen(false), []);
  const toggleMobileMenu = useCallback(
    () => setIsMobileMenuOpen((current) => !current),
    [],
  );
  const toggleSidebar = useCallback(
    () => setIsSidebarCollapsed((current) => !current),
    [],
  );

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  const isStaff = user?.role === "staff";
  if (isStaff && !STAFF_PATHS.includes(location.pathname)) {
    return <Navigate to="/admin2" replace />;
  }

  return (
    <div className="pln-layout">
      <Sidebar
        isOpen={isMobileMenuOpen}
        isCollapsed={isSidebarCollapsed}
        onClose={closeMobileMenu}
        onToggleCollapse={toggleSidebar}
      />

      <main className="pln-layout-main">
        <div className="pl-mobile-menu-bar">
          <button
            className="pl-mobile-menu-trigger"
            type="button"
            onClick={toggleMobileMenu}
            aria-label={isMobileMenuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={isMobileMenuOpen}
            aria-controls="pl-sidebar"
          >
            <Menu size={20} aria-hidden="true" />
            <span>Menu</span>
          </button>
        </div>

        <div className="pln-layout-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
