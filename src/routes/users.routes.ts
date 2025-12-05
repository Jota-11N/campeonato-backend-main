// routes/users.routes.ts
import { Router } from "express";
import { 
  getProfile, 
  updateProfile, 
  getUserStats, 
  deleteAccount,
  getFollowedTournaments
} from "../controllers/users.controller";
import { sharedRoutes, userRoutes } from "../middleware/auth";

const router = Router();

// ==================== RUTAS COMPARTIDAS (ADMIN y USER) ====================
// Tanto administradores como usuarios pueden ver/actualizar su perfil

router.get("/profile", ...sharedRoutes(), getProfile);
router.put("/profile", ...sharedRoutes(), updateProfile);

// ==================== RUTAS ESPECÍFICAS DE USUARIO ====================
// Solo para usuarios normales (Front Office)

router.get("/followed-tournaments", ...userRoutes(), getFollowedTournaments);
router.get("/stats", ...userRoutes(), getUserStats);

// ==================== RUTAS DE ADMINISTRACIÓN (PARA FUTURO) ====================
// Descomentar cuando quieras que admins gestionen otros usuarios

// router.get("/", ...adminRoutes(), getAllUsers); // Solo admin ve todos usuarios
// router.get("/:id", ...sharedRoutes(), getUserById); // Ver perfil de otro (si permiso)
// router.put("/:id", ...adminRoutes(), updateUserByAdmin); // Admin actualiza otros
// router.delete("/:id", ...adminRoutes(), deleteUserByAdmin); // Admin elimina otros

// ==================== RUTA DE ELIMINACIÓN DE CUENTA ====================
// Según tu controlador, decidir si es solo user o también admin puede

router.delete("/account", ...sharedRoutes(), deleteAccount); // Cada usuario elimina su cuenta
// O si prefieres:
// router.delete("/account", ...userRoutes(), deleteAccount); // Solo usuarios normales

export default router;