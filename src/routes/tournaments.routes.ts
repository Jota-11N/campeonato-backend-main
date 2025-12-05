// routes/tournaments.routes.ts
import { Router } from "express";
import { 
  createTournament, 
  getTournaments, 
  getTournament,
  updateTournament,
  deleteTournament 
} from "../controllers/tournaments.controller";
import { adminRoutes, publicRoutes, userRoutes } from "../middleware/auth";

const router = Router();

// ==================== RUTAS PÚBLICAS ====================
// Cualquiera puede ver torneos

router.get("/", ...publicRoutes(), getTournaments);
router.get("/:id", ...publicRoutes(), getTournament);

// ==================== RUTAS DE ADMINISTRACIÓN ====================
// Solo administradores pueden crear, actualizar y eliminar torneos

router.post("/", ...adminRoutes(), createTournament);
router.put("/:id", ...adminRoutes(), updateTournament);
router.delete("/:id", ...adminRoutes(), deleteTournament);

// ==================== RUTAS PARA USUARIOS (OPCIONALES - FUTURO) ====================
// Descomentar cuando quieras que usuarios puedan seguir torneos

// router.post("/:id/follow", ...userRoutes(), followTournament);
// router.delete("/:id/follow", ...userRoutes(), unfollowTournament);
// router.get("/:id/followers", ...publicRoutes(), getTournamentFollowers);
// router.get("/:id/upcoming-matches", ...publicRoutes(), getUpcomingMatches);

export default router;