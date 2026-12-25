import express from "express";
import { loginUser, registerUser } from "../controllers/authController.js";
import {
  requestPasswordReset,
  verifyPasswordResetPin,
  resetPassword,
} from "../controllers/passwordResetController.js";

const router = express.Router();

router.post("/login", loginUser);
router.post("/register", registerUser);
router.post("/forgot-password", requestPasswordReset);
router.post("/verify-reset-pin", verifyPasswordResetPin);
router.post("/reset-password", resetPassword);

export default router;
