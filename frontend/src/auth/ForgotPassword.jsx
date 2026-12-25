import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Mail, Lock, KeyRound, AlertCircle, CheckCircle2 } from "lucide-react";
import apiClient from "../api/client.js";
import "./AuthStyles.css";
import "./PasswordReset.css";

export default function ForgotPassword() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const runRequest = async (action) => {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const requestPin = (event) => {
    event.preventDefault();
    runRequest(async () => {
      const response = await apiClient.post("/auth/forgot-password", { email });
      setMessage(response.data.message || "If an account exists for that email, a PIN has been sent.");
      setStep(2);
    });
  };

  const verifyPin = (event) => {
    event.preventDefault();
    runRequest(async () => {
      const response = await apiClient.post("/auth/verify-reset-pin", { email, pin });
      setResetToken(response.data.resetToken);
      setMessage(response.data.message);
      setStep(3);
    });
  };

  const changePassword = (event) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }
    runRequest(async () => {
      await apiClient.post("/auth/reset-password", { email, resetToken, password });
      navigate("/login", { replace: true, state: { message: "Password changed. Please log in with your new password." } });
    });
  };

  return (
    <div className="sp-auth">
      <div className="sp-auth-shell sp-reset-shell">
        <aside className="sp-auth-brand">
          <Link to="/" className="sp-auth-logo">
            <span className="sp-auth-logo-mark">S</span>
            <span>ShiftPulse</span>
          </Link>
          <div className="sp-auth-brand-copy">
            <h1>Get back to work</h1>
            <p>Securely recover access to your ShiftPulse account using your registered email address.</p>
          </div>
          <ul className="sp-auth-points">
            <li>Email verification</li>
            <li>One-time reset access</li>
            <li>Your new password stays private</li>
          </ul>
        </aside>

        <main className="sp-auth-main">
          <div className="sp-auth-card">
            <div className="sp-auth-card-head">
              <div className="sp-reset-step">Step {step} of 3</div>
              <h2>{step === 1 ? "Forgot password?" : step === 2 ? "Check your email" : "Create a new password"}</h2>
              <p>{step === 1 ? "Enter the email address linked to your account." : step === 2 ? `Enter the six-digit PIN sent to ${email}.` : "Choose a strong password you have not used before."}</p>
            </div>

            {error && <div className="sp-auth-alert" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
            {message && <div className="sp-auth-alert sp-auth-alert--success" role="status"><CheckCircle2 size={16} /><span>{message}</span></div>}

            {step === 1 && (
              <form onSubmit={requestPin} className="sp-auth-form">
                <div className="sp-field">
                  <label htmlFor="reset-email">Email address</label>
                  <div className="sp-input-wrap">
                    <Mail size={16} className="sp-input-icon" aria-hidden />
                    <input id="reset-email" type="email" autoComplete="email" placeholder="alex@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </div>
                </div>
                <button type="submit" className="sp-auth-submit" disabled={loading}>{loading ? "Sending PIN…" : "Send reset PIN"} {!loading && <ArrowRight size={16} />}</button>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={verifyPin} className="sp-auth-form">
                <div className="sp-field">
                  <label htmlFor="reset-pin">Six-digit PIN</label>
                  <div className="sp-input-wrap">
                    <KeyRound size={16} className="sp-input-icon" aria-hidden />
                    <input id="reset-pin" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="123456" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} required />
                  </div>
                </div>
                <button type="submit" className="sp-auth-submit" disabled={loading || pin.length !== 6}>{loading ? "Verifying…" : "Verify PIN"} {!loading && <ArrowRight size={16} />}</button>
                <button type="button" className="sp-reset-text-button" disabled={loading} onClick={() => { setStep(1); setPin(""); setMessage(""); setError(""); }}>Use a different email</button>
              </form>
            )}

            {step === 3 && (
              <form onSubmit={changePassword} className="sp-auth-form">
                <div className="sp-field">
                  <label htmlFor="new-password">New password</label>
                  <div className="sp-input-wrap">
                    <Lock size={16} className="sp-input-icon" aria-hidden />
                    <input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} required />
                  </div>
                </div>
                <div className="sp-field">
                  <label htmlFor="confirm-password">Confirm new password</label>
                  <div className="sp-input-wrap">
                    <Lock size={16} className="sp-input-icon" aria-hidden />
                    <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
                  </div>
                </div>
                <button type="submit" className="sp-auth-submit" disabled={loading}>{loading ? "Updating password…" : "Save new password"} {!loading && <ArrowRight size={16} />}</button>
              </form>
            )}

            <p className="sp-auth-footer"><Link to="/login"><ArrowLeft size={14} /> Back to login</Link></p>
          </div>
        </main>
      </div>
    </div>
  );
}
