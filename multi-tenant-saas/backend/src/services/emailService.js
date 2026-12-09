import nodemailer from "nodemailer";

const getTransporter = () => {
  const user = process.env.GMAIL_USER;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!user || !clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Gmail OAuth2 credentials are missing. Set GMAIL_USER, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN."
    );
  }

  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      type: "OAuth2",
      user,
      clientId,
      clientSecret,
      refreshToken,
    },
  });
};

// Create the transporter only when an email is sent. This keeps the API
// available when optional email credentials have not yet been configured.
const transporter = {
  sendMail: (...args) => getTransporter().sendMail(...args),
  verify: (...args) => getTransporter().verify(...args),
};

export default transporter;

export const sendEmail = async ({ to, subject, html, text }) => {
  if (!to || (Array.isArray(to) && to.length === 0)) {
    throw new Error("At least one email recipient is required.");
  }

  if (!subject || (!html && !text)) {
    throw new Error("Email subject and message content are required.");
  }

  try {
    const result = await getTransporter().sendMail({
      from: process.env.EMAIL_FROM || process.env.GMAIL_USER,
      to,
      subject,
      html,
      text,
    });

    console.log("Email sent:", result.messageId);
    return result;
  } catch (error) {
    console.error("Email sending failed:", error.message);
    throw error;
  }
};
