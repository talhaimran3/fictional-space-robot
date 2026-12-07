import { useCallback, useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar/index.jsx";
import TopBar from "./TopBar/index.jsx";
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
        <TopBar onOpenMobileMenu={toggleMobileMenu} isMobileMenuOpen={isMobileMenuOpen} />

        <div className="pln-layout-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
