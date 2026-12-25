import express from "express";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { requireRoles } from "../middleware/roleAccess.middleware.js";
import {
  getMonthlyTimesheet,
  saveManualAttendance,
  saveMonthlyEmployeeRate,
} from "../controllers/timesheetController.js";

const router = express.Router();

router.get("/monthly", authenticateToken, getMonthlyTimesheet);
router.put("/monthly-rate/:employeeId/:month", authenticateToken, requireRoles("developer", "admin", "manager"), saveMonthlyEmployeeRate);
router.put("/manual/:employeeId/:date", authenticateToken, requireRoles("developer", "admin", "manager"), saveManualAttendance);

export default router;
