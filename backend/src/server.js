import express from "express";
import dotenv from "dotenv";
import shiftRoutes from "./routes/shiftRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import timesheetRoutes from "./routes/timesheetRoutes.js";
import organizationRoutes from "./routes/organizationRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import membersRoutes from "./routes/membersRoutes.js";
import employeeRoutes from "./routes/employeeRoutes.js";
import developerDatabaseRoutes from "./routes/developerDatabaseRoutes.js";
import budgetPerformanceRoutes from "./routes/budgetPerformanceRoutes.js";
import globalPayrollConfigRoutes from "./routes/globalPayrollConfigRoutes.js";
import payrollRoutes from "./routes/payrollRoutes.js";
import cors from "cors";
import db from "./config/database.js";
import { getLocalProfileImageDirectory } from "./utils/localProfileStorage.js";

dotenv.config();

const app = express();
app.set("trust proxy", 1);

const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === "production";
const configuredFrontendUrls =
  process.env.DELPOYED_FRONTEND_URL || process.env.FRONTEND_URL || "";
const frontendUrls = configuredFrontendUrls
  .split(",")
  .map((url) => url.trim().replace(/\/$/, ""))
  .filter(Boolean);

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required before the backend can start.");
}

// if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) {
//   throw new Error("JWT_SECRET must be configured and contain at least 32 bytes.");
// }

if (isProduction && frontendUrls.length === 0) {
  throw new Error("Set FRONTEND_URL or FRONTEND_URLS to your production frontend origin.");
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);

      let isCodespacesFrontend = false;
      if (!isProduction) {
        try {
          const parsedOrigin = new URL(origin);
          isCodespacesFrontend =
            parsedOrigin.protocol === "https:" &&
            /-5173\.app\.github\.dev$/i.test(parsedOrigin.hostname);
        } catch {
          isCodespacesFrontend = false;
        }
      }

      callback(null, frontendUrls.includes(origin.replace(/\/$/, "")) || isCodespacesFrontend);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    allowedHeaders: ["Content-Type", "Authorization", "x-tenant-id"],
    credentials: true,
  }),
);

app.use(express.json());

app.use(
  "/uploads/profile-images",
  express.static(getLocalProfileImageDirectory(), {
    fallthrough: true,
    index: false,
    dotfiles: "deny",
    maxAge: "7d",
    immutable: true,
  }),
);

app.get("/", (req, res) => {
  res.json({ success: true, message: "ShiftPulse API is running." });
});

app.get("/api/health-check", async (req, res) => {
  const healthCheck = {
    status: "healthy",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    services: {
      api: { status: "up" },
      postgres: { status: "down", latency_ms: null },
    },
    system: {
      memoryUsage: process.memoryUsage(),
    },
  };

  try {
    const dbStartTime = performance.now();
    await db.query("SELECT NOW();");
    healthCheck.services.postgres.status = "up";
    healthCheck.services.postgres.latency_ms = Math.round(performance.now() - dbStartTime);
  } catch (dbError) {
    healthCheck.status = "unhealthy";
    healthCheck.services.postgres.status = "down";
    console.error("Health check database query failed:", dbError.message);
  }

  return res.status(healthCheck.status === "healthy" ? 200 : 503).json(healthCheck);
});

app.use("/api/organizations", organizationRoutes);
app.use("/api/members", membersRoutes);
app.use("/api/shifts", shiftRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/attendance", timesheetRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/developer", developerDatabaseRoutes);
app.use("/api/budget-performance", budgetPerformanceRoutes);
app.use("/api/payroll-config", globalPayrollConfigRoutes);
app.use("/api/payroll", payrollRoutes);

app.use((req, res) => {
  res.status(404).json({ error: "The requested API route path does not exist." });
});

app.listen(PORT, () => {
  console.log(`ShiftPulse API listening on port ${PORT}.`);
});
