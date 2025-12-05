// routes/teams.routes.ts - VERSIÓN FINAL
import { Router } from "express";
import * as ctrl from "../controllers/teams.controller";
import { adminRoutes, publicRoutes } from "../middleware/auth";

const router = Router();

// ==================== RUTAS PÚBLICAS ====================
// Cualquiera puede ver equipos y sus jugadores
router.get("/", ...publicRoutes(), ctrl.list);
router.get("/:id/players", ...publicRoutes(), ctrl.getTeamPlayers);
router.get("/:id", ...publicRoutes(), ctrl.getTeamById);
router.get("/by-category/:categoryId", ...publicRoutes(), ctrl.getTeamsByCategory);

// ==================== RUTAS DE ADMINISTRACIÓN ====================
// Solo administradores pueden crear, actualizar y eliminar equipos
router.post("/", ...adminRoutes(), ctrl.create);
router.put("/:id", ...adminRoutes(), ctrl.updateTeam);
router.delete("/:id", ...adminRoutes(), ctrl.deleteTeam);
router.post("/:id/players", ...adminRoutes(), ctrl.addPlayerToTeam);

// ✅ NUEVAS RUTAS PARA GESTIÓN DE CATEGORÍAS (solo ADMIN)
router.post("/:teamId/categories/:categoryId", ...adminRoutes(), ctrl.addTeamToCategory);
router.delete("/:teamId/categories/:categoryId", ...adminRoutes(), ctrl.removeTeamFromCategory);

export default router;