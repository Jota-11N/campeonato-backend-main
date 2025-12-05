import { Router } from "express";
import {
  register,
  login,
  forgotPassword,
  resetPassword,
  verifyEmail,
  googleLogin,
  facebookLogin,
  verifyToken,
  resendVerification,
  getCurrentUser,
  logout,
  checkEmailExistence,
  setPassword,
  completeFacebookEmail // ← NUEVO IMPORT
} from "../controllers/auth.controller";
import { publicRoutes, sharedRoutes } from "../middleware/auth";

const router = Router();

// ==================== RUTAS PÚBLICAS ====================
router.post("/register", register);
router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password/:token", resetPassword);
router.get("/verify-email/:token", verifyEmail);
router.post("/resend-verification", resendVerification);
router.post("/google", googleLogin);
router.post("/facebook", facebookLogin);
router.post("/check-email", checkEmailExistence);
router.post("/set-password/:token", setPassword);

// ==================== RUTA PARA COMPLETAR EMAIL DE FACEBOOK ====================
router.post("/facebook/complete-email", ...sharedRoutes(), completeFacebookEmail);

// ==================== RUTAS CON AUTENTICACIÓN OPCIONAL ====================
router.get("/me", ...publicRoutes(), getCurrentUser);

// ==================== RUTAS AUTENTICADAS ====================
router.get("/verify", ...sharedRoutes(), verifyToken);
router.post("/logout", ...sharedRoutes(), logout);

export default router;