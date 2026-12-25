import db from "../config/database.js";
import { sendEmail } from "./emailService.js";

/**
 * Notifications are best-effort: an email provider failure must never undo
 * a successful database operation or change its HTTP response.
 */
export const sendEmailSafely = async ({ to, subject, html, event = "notification" }) => {
  const recipients = [...new Set((Array.isArray(to) ? to : [to]).filter(Boolean))];
  if (!recipients.length) {
    console.warn(`[email:${event}] skipped: no recipient`);
    return;
  }

  try {
    const result = await sendEmail({ to: recipients, subject, html });
    console.info(`[email:${event}] accepted by Gmail`, {
      recipientCount: recipients.length,
      messageId: result.messageId,
    });
  } catch (error) {
    console.error(`[email:${event}] failed`, {
      code: error.code || "EMAIL_ERROR",
      responseCode: error.responseCode || null,
      message: error.message,
    });
  }
};

export const notifyEmployeeAndOrganizationManagers = async ({
  employee,
  organizationId,
  email,
  event = "employee.changed",
}) => {
  try {
    const { rows } = await db.query(
      `SELECT email
       FROM users
       WHERE organization_id = $1
         AND role IN ('admin', 'manager')
         AND email IS NOT NULL`,
      [organizationId],
    );

    const recipients = [
      employee?.email,
      ...rows.map((row) => row.email),
    ];
    // Send separately so recipients cannot see one another in the To field.
    await Promise.all(recipients.map((recipient) => sendEmailSafely({ to: recipient, ...email, event })));
  } catch (error) {
    console.error(`[email:${event}] recipient lookup failed:`, error.message);
  }
};
