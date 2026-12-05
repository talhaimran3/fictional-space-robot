import React from "react";
import { Menu } from "lucide-react";

export default function MobileMenuButton({ onClick, isOpen = false }) {
  return (
    <button
      className="pl-mobile-hamburger"
      type="button"
      onClick={onClick}
      aria-label={isOpen ? "Close navigation" : "Open navigation"}
      aria-expanded={isOpen}
      aria-controls="pl-sidebar"
    >
      <Menu size={21} aria-hidden="true" />
    </button>
  );
}