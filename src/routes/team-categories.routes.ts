// routes/team-categories.routes.ts
import { Router } from "express";
import { prisma } from "../lib/prisma";
import { adminRoutes } from "../middleware/auth";

const router = Router();

// ==================== RUTAS DE ADMINISTRACIÓN ====================
// Solo administradores pueden gestionar equipos en categorías

router.post("/", ...adminRoutes(), async (req, res) => {
  try {
    const { teamId, categoryId } = req.body;
    
    const teamCategory = await prisma.teamCategory.create({
      data: {
        teamId: parseInt(teamId),
        categoryId: parseInt(categoryId)
      },
      include: {
        team: true,
        category: true
      }
    });
    
    res.status(201).json(teamCategory);
  } catch (error) {
    console.error("Error adding team to category:", error);
    res.status(500).json({ error: "Error al agregar equipo a categoría" });
  }
});

router.delete("/:id", ...adminRoutes(), async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    
    await prisma.teamCategory.delete({
      where: { id }
    });
    
    res.json({ message: "Equipo removido de la categoría" });
  } catch (error) {
    console.error("Error removing team from category:", error);
    res.status(500).json({ error: "Error al remover equipo de categoría" });
  }
});

export default router;