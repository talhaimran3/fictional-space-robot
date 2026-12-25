import express from "express";
import {
  addorganization,
  deactivateOrganization,
  getAllorganizations,
  getAllShifts,
  getAllUsers,
  editOrganization,
  reactivateOrganization,
  uploadOrganizationLogo,
} from "../controllers/adminController.js";
import { authenticateToken } from "../middleware/auth.middleware.js";
import { requireRoles, requireWorkspaceManagement } from "../middleware/roleAccess.middleware.js";

const router = express.Router();

router.post("/create-tenant", authenticateToken, requireRoles("developer"), addorganization);
router.get("/organizations/all", authenticateToken, requireWorkspaceManagement, getAllorganizations);
router.get("/users/all", authenticateToken, requireWorkspaceManagement, getAllUsers);
router.get("/shifts/all", authenticateToken, requireWorkspaceManagement, getAllShifts);
router.put("/update-tenant/:id", authenticateToken, requireRoles("developer"), editOrganization);
router.put(
  "/organizations/:id/logo",
  authenticateToken,
  requireRoles("developer"),
  express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "5mb" }),
  uploadOrganizationLogo,
);
router.patch("/deactivate-tenant/:id", authenticateToken, requireRoles("developer"), deactivateOrganization);
router.patch("/reactivate-tenant/:id", authenticateToken, requireRoles("developer"), reactivateOrganization);

export default router;
