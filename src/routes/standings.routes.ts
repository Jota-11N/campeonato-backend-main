// routes/standings.routes.ts
import { Router } from "express";
import { getTournamentStandings, getTeamStats } from "../controllers/standings.controller";
import { publicRoutes } from "../middleware/auth";

const router = Router();

// ==================== RUTAS PÚBLICAS ====================
// Cualquiera puede ver tablas de posiciones y estadísticas

router.get("/tournaments/:tournamentId/standings", ...publicRoutes(), getTournamentStandings);
router.get("/tournaments/:tournamentId/teams/:teamId/stats", ...publicRoutes(), getTeamStats);

export default router;