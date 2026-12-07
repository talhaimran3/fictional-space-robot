import { createHash, randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import db from "../config/database.js";
import { sendEmail } from "../services/emailService.js";
import { passwordResetEmail } from "../templates/emailTemplates.js";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const generic = "If an account exists for that email, a password reset PIN has been sent.";

export const requestPasswordReset = async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return res.status(400).json({ message: "Enter a valid email address." });
  try {
    const user = await db.query("SELECT email, full_name FROM users WHERE LOWER(email) = $1 LIMIT 1", [email]);
    if (!user.rows.length) return res.json({ message: generic });

    const previous = await db.query("SELECT requested_at FROM password_reset_tokens WHERE email = $1", [email]);
    if (previous.rows[0] && Date.now() - new Date(previous.rows[0].requested_at).getTime() < 60000)
      return res.json({ message: generic });

    const pin = String(randomInt(100000, 1000000));
    await db.query(`INSERT INTO password_reset_tokens (email, pin_hash, expires_at, attempts, requested_at)
      VALUES ($1, $2, NOW() + INTERVAL '10 minutes', 0, NOW())
      ON CONFLICT (email) DO UPDATE SET pin_hash = EXCLUDED.pin_hash,
      expires_at = EXCLUDED.expires_at, attempts = 0, requested_at = NOW(),
      verified_token_hash = NULL, verified_expires_at = NULL`, [email, hash(pin)]);
    await sendEmail({ to: user.rows[0].email, ...passwordResetEmail({ name: user.rows[0].full_name, pin }) });
    return res.json({ message: generic });
  } catch (error) {
    console.error("[password-reset:request] failed:", error.message);
    return res.json({ message: generic });
  }
};

export const verifyPasswordResetPin = async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const pin = String(req.body?.pin || "").trim();
  if (!email || !/^\d{6}$/.test(pin))
    return res.status(400).json({ message: "Enter the email address and six-digit PIN." });
  const resetToken = randomBytes(32).toString("hex");
  try {
    const result = await db.query(`UPDATE password_reset_tokens
      SET pin_hash = NULL, verified_token_hash = $3,
          verified_expires_at = NOW() + INTERVAL '10 minutes'
      WHERE email = $1 AND pin_hash = $2 AND expires_at > NOW() AND attempts < 5
      RETURNING email`, [email, hash(pin), hash(resetToken)]);
    if (!result.rows.length) {
      await db.query(`UPDATE password_reset_tokens SET attempts = attempts + 1
        WHERE email = $1 AND pin_hash IS NOT NULL AND expires_at > NOW() AND attempts < 5`, [email]);
      return res.status(400).json({ message: "The PIN is invalid or has expired. Request a new PIN and try again." });
    }
    return res.json({ message: "PIN verified. You can now create a new password.", resetToken });
  } catch (error) {
    console.error("[password-reset:verify] failed:", error.message);
    return res.status(500).json({ message: "Unable to verify the PIN right now. Please try again." });
  }
};

export const resetPassword = async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const resetToken = String(req.body?.resetToken || "");
  const password = String(req.body?.password || "");
  if (!email || !/^[a-f0-9]{64}$/.test(resetToken))
    return res.status(400).json({ message: "Your password reset session is invalid. Start again." });
  if (password.length < 8 || password.length > 128)
    return res.status(400).json({ message: "Password must be between 8 and 128 characters." });
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await db.query(`WITH consumed AS (
        DELETE FROM password_reset_tokens
        WHERE email = $1 AND verified_token_hash = $2 AND verified_expires_at > NOW()
        RETURNING email
      )
      UPDATE users SET password = $3
      WHERE LOWER(email) = $1 AND EXISTS (SELECT 1 FROM consumed)
      RETURNING id`, [email, hash(resetToken), hashedPassword]);
    if (!result.rows.length)
      return res.status(400).json({ message: "Your password reset session has expired or was already used. Start again." });
    return res.json({ message: "Your password has been changed. You can now log in." });
  } catch (error) {
    console.error("[password-reset:complete] failed:", error.message);
    return res.status(500).json({ message: "Unable to update your password right now. Please try again." });
  }
};
