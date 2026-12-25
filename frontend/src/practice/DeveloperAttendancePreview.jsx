import { Fingerprint, ScanFace, QrCode, Info, Clock3 } from "lucide-react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/authContext";
import "./DeveloperAttendancePreview.css";

const METHODS = [
  { title: "QR Code", description: "Employees scan a QR code displayed at their workplace.", icon: QrCode },
  { title: "PIN", description: "Employees enter a personal PIN to record attendance.", icon: Fingerprint },
  { title: "Face Scan", description: "Employees verify their identity using a face scan.", icon: ScanFace },
];

export default function DeveloperAttendancePreview() {
  const { user } = useAuth();
  const role = String(user?.role || "").toLowerCase();

  if (role !== "developer") return <Navigate to="/admin2" replace />;

  return (
    <div className="dev-attendance-page">
      <div className="dev-attendance-heading">
        <div>
          <span className="dev-attendance-eyebrow">WORKFORCE MANAGEMENT</span>
          <h1>Attendance</h1>
          <p>Review possible clock-in and clock-out methods for ShiftPulse.</p>
        </div>
        <span className="dev-attendance-status">Not implemented</span>
      </div>

      <section className="dev-attendance-notice">
        <Info size={19} />
        <div>
          <strong>Attendance has not been implemented yet</strong>
          <p>This is a preview for product feedback. No attendance is recorded, and none of the methods below are active.</p>
        </div>
      </section>

      <section className="dev-attendance-section">
        <div className="dev-attendance-section-heading">
          <div>
            <h2>Clock-in and clock-out methods</h2>
            <p>Gather feedback before choosing how attendance should work.</p>
          </div>
          <span className="dev-attendance-preview-label">Preview only</span>
        </div>
        <div className="dev-attendance-methods">
          {METHODS.map(({ title, description, icon: Icon }) => (
            <article className="dev-attendance-method" key={title}>
              <div className="dev-attendance-method-icon"><Icon size={22} /></div>
              <div className="dev-attendance-method-copy">
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
              <span className="dev-attendance-method-status">Not implemented</span>
            </article>
          ))}
        </div>
      </section>

      <section className="dev-attendance-empty">
        <div className="dev-attendance-empty-icon"><Clock3 size={24} /></div>
        <h2>Attendance records will appear here</h2>
        <p>Clock-in, clock-out, timesheets and approval workflows will be considered after feedback has been collected.</p>
      </section>
    </div>
  );
}
