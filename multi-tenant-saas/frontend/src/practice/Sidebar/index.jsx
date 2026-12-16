import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Moon, Sun } from "lucide-react";
import { useAuth } from "../../context/authContext";
import SidebarHeader from "./SidebarHeader";
import SidebarNav from "./SidebarNav";
import SidebarProfile from "./SidebarProfile";
import { MANAGEMENT_ITEMS, STAFF_ITEMS } from "./navigation";
import "./Sidebar.css";

export default function Sidebar({
  isOpen = false,
  isCollapsed = false,
  onClose,
  onToggleCollapse,
  theme = "light",
  onToggleTheme,
}) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const items = user?.role === "staff" ? STAFF_ITEMS : MANAGEMENT_ITEMS;
  const activePath = pathname === "/admin2/dashboard" ? "/admin2" : pathname;

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {isOpen && (
        <button className="pl-mobile-backdrop" type="button" onClick={onClose} aria-label="Close navigation" tabIndex={-1} />
      )}
      <aside
        id="pl-sidebar"
        className={["pl-sidebar", isOpen ? "is-open" : "", isCollapsed ? "is-collapsed" : ""].filter(Boolean).join(" ")}
        aria-label="Main navigation"
      >
        <SidebarHeader onClose={onClose} isCollapsed={isCollapsed} onToggleCollapse={onToggleCollapse} />
        <SidebarNav items={items} activePath={activePath} onNavigate={onClose} />
        <div className="pl-sidebar-spacer" />
        <button className="sp-menu-theme-toggle" type="button" onClick={onToggleTheme}>
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          <span>Switch to {theme === "dark" ? "light" : "dark"} mode</span>
        </button>
        <SidebarProfile isCollapsed={isCollapsed} onNavigate={onClose} />
      </aside>
    </>
  );
}
