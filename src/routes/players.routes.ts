// routes/players.routes.ts
import { Router } from "express";
import * as ctrl from "../controllers/players.controller";
import { adminRoutes, publicRoutes, userRoutes } from "../middleware/auth";

const router = Router();

// ==================== RUTAS PÚBLICAS ====================
// Cualquiera puede ver la lista de jugadores

router.get("/", ...publicRoutes(), ctrl.list);

// ==================== RUTAS DE ADMINISTRACIÓN ====================
// Solo administradores pueden crear jugadores

router.post("/", ...adminRoutes(), ctrl.create);

// ==================== RUTAS PARA FUTURAS FUNCIONALIDADES ====================
// Descomentar cuando quieras implementar estas funcionalidades

// router.get("/:id", ...publicRoutes(), ctrl.getPlayerById);
// router.get("/team/:teamId", ...publicRoutes(), ctrl.getTeamPlayers);
// router.put("/:id", ...adminRoutes(), ctrl.updatePlayer);
// router.delete("/:id", ...adminRoutes(), ctrl.deletePlayer);
// router.post("/:id/assign-team", ...adminRoutes(), ctrl.assignToTeam);
// router.get("/search/:term", ...publicRoutes(), ctrl.searchPlayers);

export default router;