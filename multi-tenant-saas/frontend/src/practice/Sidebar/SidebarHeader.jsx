import React from "react";
import { Link } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";

export default function SidebarHeader({
  onClose,
  isCollapsed = false,
  onToggleCollapse,
}) {
  return (
    <div className={`pl-brand-row${isCollapsed ? " is-collapsed" : ""}`}>
      <Link
        className="pl-brand"
        to="/admin2"
        onClick={onClose}
        aria-label="Plannr home"
        title={isCollapsed ? "Plannr home" : undefined}
      >
        <span className="pl-brand-mark" aria-hidden="true">
          p<span />
        </span>
        <strong>plannr</strong>
      </Link>

      <button
        className="pl-collapse-toggle"
        type="button"
        onClick={onToggleCollapse}
        aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-pressed={isCollapsed}
        title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {isCollapsed ? (
          <PanelLeftOpen size={19} aria-hidden="true" />
        ) : (
          <PanelLeftClose size={19} aria-hidden="true" />
        )}
      </button>

      <button
        className="pl-mobile-close"
        type="button"
        onClick={onClose}
        aria-label="Close navigation"
      >
        <X size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
