import { useCallback, useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar/index.jsx";
import TopBar from "./TopBar/index.jsx";
import { useAuth } from "../context/authContext";
import "./AdminLayout.css";
import "./AdminTheme.css";

const STAFF_PATHS = ["/admin2", "/admin2/my-schedule", "/admin2/my-hours", "/admin2/timesheets", "/admin2/team", "/admin2/profile"];

export default function AdminLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("shiftpulse-theme") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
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
      try {
        localStorage.setItem("shiftpulse-theme", next);
      } catch {
        // Keep the current session theme if storage is unavailable.
      }
      return next;
    });
  }, []);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.body.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    const syncTheme = (event) => {
      if (event.key === "shiftpulse-theme") {
        setTheme(event.newValue === "dark" ? "dark" : "light");
      }
    };
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);

  useEffect(() => () => {
    delete document.documentElement.dataset.theme;
    delete document.body.dataset.theme;
    document.documentElement.style.colorScheme = "";
  }, []);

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
      />

      <main className="pln-layout-main">
        <TopBar
          onOpenMobileMenu={toggleMobileMenu}
          isMobileMenuOpen={isMobileMenuOpen}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
        <div className="pln-layout-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
