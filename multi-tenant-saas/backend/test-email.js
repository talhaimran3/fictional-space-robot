
import dotenv from "dotenv";

dotenv.config();

const recipient = process.argv[2];

if (!recipient) {
    console.error("Usage: node test-email.js recipient@example.com");
    process.exit(1);
}

try {
    // Import after loading .env because emailService creates its transporter
    // when the module is imported.
    const { sendEmail } = await import("./src/services/emailService.js");

    console.log("Sending test email...");

    const result = await sendEmail({
        to: recipient,
        subject: "Gmail OAuth2 Integration Test",
        text: "Success! Your SaaS backend has sent this email using Gmail OAuth2 and Nodemailer.",
        html: `
      <h2>Gmail OAuth2 Test</h2>
      <p>Your SaaS backend successfully sent this email using Gmail OAuth2 and Nodemailer.</p>
      <p>Email integration is working.</p>
    `,
    });

    console.log("SUCCESS: Email accepted by Gmail.");
    console.log("Message ID:", result.messageId);
} catch (error) {
    console.error("FAILED:", error.message);
    process.exitCode = 1;
}
