import React from "react";
import { useAuth } from "../context/authContext";
import PlannrDashboard from "./PlannrDashboard";
import StaffSchedule from "./StaffSchedule";
import MobileDashboard from "./MobileDashboard";
import "./MobileDashboard.css";

export default function WorkspaceHome() {
  const { user } = useAuth();
  return (
    <>
      <div className="sp-desktop-dashboard">
        {user?.role === "staff" ? <StaffSchedule /> : <PlannrDashboard />}
      </div>
      <div className="sp-mobile-dashboard">
        <MobileDashboard />
      </div>
    </>
  );
}
