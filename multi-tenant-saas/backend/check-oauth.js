
import dotenv from "dotenv";

dotenv.config();

const required = [
  "GMAIL_USER",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_REFRESH_TOKEN",
];

const missing = required.filter((key) => !process.env[key]);

if (missing.length) {
  console.error("Missing variables:", missing.join(", "));
  process.exit(1);
}

const body = new URLSearchParams({
  client_id: process.env.GOOGLE_CLIENT_ID,
  client_secret: process.env.GOOGLE_CLIENT_SECRET,
  refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
  grant_type: "refresh_token",
});

try {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  const result = await response.json();

  // console.log("HTTP status:", response.status);

  if (response.ok) {
    console.log("OAuth authentication successful.");
    console.log("Access token received:", Boolean(result.access_token));
    console.log("Token type:", result.token_type);
    console.log("Expires in:", result.expires_in, "seconds");
  } else {
    console.error("Google OAuth error:", result.error);
    console.error("Description:", result.error_description);
  }
} catch (error) {
  console.error("Diagnostic failed:", error.message);
}
