import { Link } from "react-router-dom";
import "./Footer.css";

export default function Footer() {
  return (
    <footer className="sp-footer">
      <div className="sp-footer-inner">
        <div className="sp-footer-brand">
          <Link className="sp-footer-logo" to="/" aria-label="ShiftPulse home">
            <span className="sp-footer-logo-mark" aria-hidden="true">S</span>
            <span>ShiftPulse</span>
          </Link>
          <p>Scheduling and timesheets, made simpler for teams that keep work moving.</p>
        </div>

        <nav className="sp-footer-cols" aria-label="Footer navigation">
          <div className="sp-footer-group">
            <h2>Product</h2>
            <Link to="/features">Features</Link>
            <Link to="/pricing">Pricing</Link>
          </div>
          <div className="sp-footer-group">
            <h2>Explore</h2>
            <Link to="/">Home</Link>
          </div>
          <div className="sp-footer-group">
            <h2>Account</h2>
            <Link to="/login">Log in</Link>
            <Link to="/register">Start free</Link>
          </div>
        </nav>
      </div>

      <div className="sp-footer-bottom">
        <span>© {new Date().getFullYear()} ShiftPulse. All rights reserved.</span>
        <span className="sp-footer-note">Built for better workdays.</span>
      </div>
    </footer>
  );
}
