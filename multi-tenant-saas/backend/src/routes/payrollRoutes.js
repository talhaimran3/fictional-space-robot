import express from "express";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { requireRoles } from "../middleware/roleAccess.middleware.js";
import {
  approveEmployeePayroll,
  deletePayrollAdjustment,
  getEmployeePayrollPreview,
  getPayrollEmployees,
  savePayrollAdjustment,
  savePayrollHourlyRate,
  updatePayrollAdjustment,
  updatePayrollBonusSelection,
  deletePayrollBonusSelection,
  savePayrollBonuses,
} from "../controllers/payrollController.js";

const router = express.Router();
router.use(authenticateToken, requireRoles("developer", "admin", "manager"));
router.get("/employees", getPayrollEmployees);
router.get("/employee/:employeeId/:month", getEmployeePayrollPreview);
router.put("/employee/:employeeId/:month/rate", savePayrollHourlyRate);
router.post("/employee/:employeeId/:month/adjustments", savePayrollAdjustment);
router.delete("/adjustments/:adjustmentId", deletePayrollAdjustment);
router.put("/adjustments/:adjustmentId", updatePayrollAdjustment);
router.put("/employee/:employeeId/:month/bonuses", savePayrollBonuses);
router.put("/employee/:employeeId/:month/bonuses/:selectionId", updatePayrollBonusSelection);
router.delete("/employee/:employeeId/:month/bonuses/:selectionId", deletePayrollBonusSelection);
router.post("/employee/:employeeId/:month/approve", approveEmployeePayroll);
export default router;
