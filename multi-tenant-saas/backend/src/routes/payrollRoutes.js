import express from "express";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { requireRoles } from "../middleware/roleAccess.middleware.js";
import {
  approveEmployeePayroll,
  deletePayrollAdjustment,
  getEmployeePayrollPreview,
  getPayrollEmployees,
  markEmployeePayrollPaid,
  savePayrollAdjustment,
  savePayrollBonuses,
} from "../controllers/payrollController.js";

const router = express.Router();
router.use(authenticateToken, requireRoles("developer", "admin", "manager"));
router.get("/employees", getPayrollEmployees);
router.get("/employee/:employeeId/:month", getEmployeePayrollPreview);
router.post("/employee/:employeeId/:month/adjustments", savePayrollAdjustment);
router.delete("/adjustments/:adjustmentId", deletePayrollAdjustment);
router.put("/employee/:employeeId/:month/bonuses", savePayrollBonuses);
router.post("/employee/:employeeId/:month/approve", approveEmployeePayroll);
router.post("/:payrollId/mark-paid", markEmployeePayrollPaid);
export default router;
