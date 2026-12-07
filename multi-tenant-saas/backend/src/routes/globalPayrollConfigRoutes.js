import express from "express";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { requireRoles } from "../middleware/roleAccess.middleware.js";
import {
  deleteGlobalBonus,
  deleteGlobalTaxSlab,
  getGlobalPayrollConfig,
  saveGlobalBonus,
  saveGlobalTaxSlab,
} from "../controllers/globalPayrollConfigController.js";

const router = express.Router();
router.use(authenticateToken, requireRoles("developer", "admin", "manager"));
router.get("/", getGlobalPayrollConfig);
router.post("/bonuses", requireRoles("developer"), saveGlobalBonus);
router.put("/bonuses/:bonusId", requireRoles("developer"), saveGlobalBonus);
router.delete("/bonuses/:bonusId", requireRoles("developer"), deleteGlobalBonus);
router.post("/tax-slabs", requireRoles("developer"), saveGlobalTaxSlab);
router.delete("/tax-slabs/:slabId", requireRoles("developer"), deleteGlobalTaxSlab);

export default router;
