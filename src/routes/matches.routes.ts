// routes/matches.routes.ts
import { Router } from "express";
import * as ctrl from "../controllers/matches.controller";
import { adminRoutes, publicRoutes, sharedRoutes } from "../middleware/auth";

const router = Router();

// ==================== RUTAS PÚBLICAS ====================
// Cualquiera puede ver partidos (con o sin autenticación)

router.get("/", ...publicRoutes(), ctrl.list);
router.get("/upcoming", ...publicRoutes(), ctrl.getUpcomingMatches);
router.get("/tournament/:tournamentId", ...publicRoutes(), ctrl.getTournamentMatches);
router.get("/tournament/:tournamentId/phases-groups", ...publicRoutes(), ctrl.getTournamentPhasesGroups);
router.get("/:id", ...publicRoutes(), ctrl.getMatch);

// ==================== RUTAS DE ADMINISTRACIÓN ====================
// Solo administradores pueden crear/actualizar partidos y resultados

router.post("/", ...adminRoutes(), ctrl.create);
router.put("/:id", ...adminRoutes(), ctrl.updateMatch);
router.post("/:id/score", ...adminRoutes(), ctrl.reportScore);

export default router;