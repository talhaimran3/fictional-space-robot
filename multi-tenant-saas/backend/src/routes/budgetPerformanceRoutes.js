import express from "express";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { requireRoles } from "../middleware/roleAccess.middleware.js";
import {
  createMonthlyExpense,
  deleteMonthlyExpense,
  getBudgetPerformanceCompanies,
  getBudgetPerformanceSummary,
  saveMonthlyBudget,
  saveMonthlyIncome,
} from "../controllers/budgetPerformanceController.js";

const router = express.Router();
const managers = ["developer", "admin", "manager"];

router.use(authenticateToken, requireRoles(...managers));
router.get("/companies", getBudgetPerformanceCompanies);
router.get("/summary", getBudgetPerformanceSummary);
router.put("/budget", saveMonthlyBudget);
router.put("/income", saveMonthlyIncome);
router.post("/expenses", createMonthlyExpense);
router.delete("/expenses/:expenseId", deleteMonthlyExpense);

export default router;
