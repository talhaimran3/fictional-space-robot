import { useCallback, useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar/index.jsx";
import TopBar from "./TopBar/index.jsx";
import { useAuth } from "../context/authContext";
import "./AdminLayout.css";

const STAFF_PATHS = ["/admin2", "/admin2/my-schedule", "/admin2/my-hours", "/admin2/timesheets", "/admin2/team", "/admin2/profile"];

export default function AdminLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("shiftpulse-theme") || "light");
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
  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      localStorage.setItem("shiftpulse-theme", next);
      return next;
    });
  }, []);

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
    <div className="pln-layout" data-theme={theme}>
      <Sidebar
        isOpen={isMobileMenuOpen}
        isCollapsed={isSidebarCollapsed}
        onClose={closeMobileMenu}
        onToggleCollapse={toggleSidebar}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="pln-layout-main">
        <TopBar onOpenMobileMenu={toggleMobileMenu} isMobileMenuOpen={isMobileMenuOpen} />
        <div className="pln-layout-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
