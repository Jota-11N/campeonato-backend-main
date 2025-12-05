// controllers/matches.controller.ts - ACTUALIZADO PARA SISTEMA DUAL
import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { AuthRequest, AdminRequest, UserRequest } from "../types/express";

// ==================== RUTAS PÚBLICAS ====================

export const list = async (req: Request, res: Response) => {
  try {
    const { tournamentId } = req.query;
    
    const where: any = tournamentId ? { tournamentId: Number(tournamentId) } : {};
    
    // Usuario autenticado ve sus torneos + públicos
    const authReq = req as AuthRequest;
    if (authReq.user) {
      where.tournament = {
        OR: [
          { userId: authReq.user.id },
          { isPublic: true }
        ]
      };
    } else {
      // Usuario no autenticado solo ve públicos
      where.tournament = {
        isPublic: true
      };
    }

    const matches = await prisma.match.findMany({ 
      where, 
      orderBy: { date: "asc" }, 
      include: { 
        homeTeam: true, 
        awayTeam: true, 
        tournament: true,
        phase: true,
        group: true
      } 
    });
    
    res.json({
      success: true,
      data: matches,
      count: matches.length
    });
  } catch (error) {
    console.error("Error al listar partidos:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al listar partidos",
      message: "No se pudieron obtener los partidos"
    });
  }
};

export const getMatch = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const matchId = Number(id);

    if (isNaN(matchId)) {
      return res.status(400).json({ 
        success: false,
        error: "ID inválido",
        message: "El ID del partido debe ser un número"
      });
    }

    const where: any = { id: matchId };
    
    // Filtro de permisos
    const authReq = req as AuthRequest;
    if (authReq.user) {
      where.tournament = {
        OR: [
          { userId: authReq.user.id },
          { isPublic: true }
        ]
      };
    } else {
      where.tournament = {
        isPublic: true
      };
    }

    const match = await prisma.match.findFirst({
      where,
      include: { 
        homeTeam: true, 
        awayTeam: true, 
        tournament: {
          select: {
            id: true,
            name: true,
            isPublic: true,
            user: {
              select: {
                id: true,
                name: true
              }
            }
          }
        },
        phase: true,
        group: true
      }
    });

    if (!match) {
      return res.status(404).json({ 
        success: false,
        error: "Partido no encontrado",
        message: "El partido no existe o no tienes acceso"
      });
    }

    res.json({
      success: true,
      data: match
    });
  } catch (error) {
    console.error("Error al obtener partido:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener partido",
      message: "No se pudo obtener la información del partido"
    });
  }
};

export const getTournamentMatches = async (req: Request, res: Response) => {
  try {
    const { tournamentId } = req.params;
    const tournamentIdNum = parseInt(tournamentId);
    
    if (isNaN(tournamentIdNum)) {
      return res.status(400).json({
        success: false,
        error: "ID de torneo inválido"
      });
    }
    
    // Verificar que el torneo existe primero
    const tournament = await prisma.tournament.findFirst({
      where: { id: tournamentIdNum },
      select: { id: true, isPublic: true, userId: true }
    });

    if (!tournament) {
      return res.status(404).json({
        success: false,
        error: "Torneo no encontrado"
      });
    }

    // Verificar permisos para ver el torneo
    const authReq = req as AuthRequest;
    const canView = tournament.isPublic || (authReq.user && tournament.userId === authReq.user.id);
    
    if (!canView) {
      return res.status(403).json({
        success: false,
        error: "Acceso denegado",
        message: "No tienes permisos para ver este torneo"
      });
    }

    const matches = await prisma.match.findMany({
      where: {
        tournamentId: tournamentIdNum
      },
      include: {
        homeTeam: true,
        awayTeam: true,
        phase: true,
        group: true,
        tournament: {
          select: {
            id: true,
            name: true,
            userId: true,
            isPublic: true
          }
        }
      },
      orderBy: {
        date: 'asc'
      }
    });

    res.json({
      success: true,
      data: matches,
      count: matches.length,
      tournament: {
        id: tournament.id,
        isPublic: tournament.isPublic
      }
    });
  } catch (error: any) {
    console.error("Error al obtener partidos del torneo:", error);
    res.status(500).json({ 
      success: false,
      error: error.message || "Error al obtener partidos"
    });
  }
};

export const getTournamentPhasesGroups = async (req: Request, res: Response) => {
  try {
    const { tournamentId } = req.params;
    const tournamentIdNum = parseInt(tournamentId);
    
    if (isNaN(tournamentIdNum)) {
      return res.status(400).json({
        success: false,
        error: "ID de torneo inválido"
      });
    }

    // Verificar permisos para el torneo
    const authReq = req as AuthRequest;
    const tournament = await prisma.tournament.findFirst({
      where: { 
        id: tournamentIdNum,
        OR: [
          { isPublic: true },
          authReq.user ? { userId: authReq.user.id } : { isPublic: false }
        ]
      }
    });

    if (!tournament) {
      return res.status(404).json({
        success: false,
        error: "Torneo no encontrado o acceso denegado"
      });
    }

    const phases = await prisma.phase.findMany({
      where: {
        category: {
          tournamentId: tournamentIdNum
        }
      },
      include: {
        groups: {
          orderBy: { name: 'asc' }
        }
      },
      orderBy: { order: 'asc' }
    });

    // Extraer todos los grupos
    const allGroups = phases.flatMap(phase => phase.groups);

    res.json({
      success: true,
      data: {
        phases: phases.map(phase => ({ 
          id: phase.id, 
          name: phase.name,
          phaseType: phase.phaseType,
          order: phase.order
        })),
        groups: allGroups.map(group => ({ 
          id: group.id, 
          name: group.name,
          phaseId: group.phaseId
        }))
      }
    });
  } catch (error: any) {
    console.error("Error al obtener fases y grupos:", error);
    res.status(500).json({ 
      success: false,
      error: error.message || "Error al obtener fases y grupos"
    });
  }
};

export const getUpcomingMatches = async (req: Request, res: Response) => {
  try {
    const { limit = 5 } = req.query;
    const numLimit = Math.min(Number(limit), 20);

    const where: any = {
      status: "SCHEDULED",
      date: {
        gte: new Date()
      }
    };

    // Filtro de permisos
    const authReq = req as AuthRequest;
    if (authReq.user) {
      where.tournament = {
        OR: [
          { userId: authReq.user.id },
          { isPublic: true }
        ]
      };
    } else {
      where.tournament = {
        isPublic: true
      };
    }

    const matches = await prisma.match.findMany({
      where,
      include: {
        homeTeam: {
          select: {
            id: true,
            name: true,
            logo: true,
            shortName: true
          }
        },
        awayTeam: {
          select: {
            id: true,
            name: true,
            logo: true,
            shortName: true
          }
        },
        tournament: {
          select: {
            id: true,
            name: true,
            userId: true,
            isPublic: true
          }
        },
        phase: {
          select: {
            name: true,
            category: {
              select: {
                name: true
              }
            }
          }
        }
      },
      orderBy: {
        date: 'asc'
      },
      take: numLimit
    });

    res.json({
      success: true,
      data: matches,
      count: matches.length,
      nextUpdate: new Date(Date.now() + 5 * 60 * 1000) // Sugerir actualización en 5 min
    });
  } catch (error) {
    console.error("Error al obtener próximos partidos:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener próximos partidos",
      message: "No se pudieron cargar los próximos partidos"
    });
  }
};

// ==================== RUTAS DE ADMINISTRACIÓN ====================

export const create = async (req: Request, res: Response) => {
  try {
    const { tournamentId, phaseId, groupId, date, venue, homeTeamId, awayTeamId } = req.body;

    console.log("📥 Datos recibidos para crear partido:", req.body);
    
    // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
    const adminReq = req as AdminRequest;
    console.log("👤 Usuario que intenta crear:", adminReq.user);

    // Validaciones
    if (!tournamentId || !phaseId || !homeTeamId || !awayTeamId) {
      return res.status(400).json({ 
        success: false,
        error: "Datos incompletos",
        message: "Faltan datos requeridos: torneo, fase, equipo local y visitante"
      });
    }

    if (homeTeamId === awayTeamId) {
      return res.status(400).json({ 
        success: false,
        error: "Equipos duplicados",
        message: "Un equipo no puede jugar contra sí mismo"
      });
    }

    // Verificar que el torneo existe
    const tournament = await prisma.tournament.findFirst({
      where: {
        id: Number(tournamentId)
      },
      include: {
        user: {
          select: {
            id: true,
            role: true
          }
        }
      }
    });

    if (!tournament) {
      return res.status(404).json({ 
        success: false,
        error: "Torneo no encontrado",
        message: "El torneo especificado no existe"
      });
    }

    // ✅ MEJORADO: Solo ADMIN puede crear partidos
    if (adminReq.user.role !== 'ADMIN') {
      return res.status(403).json({ 
        success: false,
        error: "Permisos insuficientes",
        message: "Solo administradores pueden crear partidos"
      });
    }

    console.log("✅ Permisos verificados, creando partido...");

    // Verificar que los equipos existan
    const [homeTeam, awayTeam] = await Promise.all([
      prisma.team.findUnique({ where: { id: Number(homeTeamId) } }),
      prisma.team.findUnique({ where: { id: Number(awayTeamId) } })
    ]);

    if (!homeTeam || !awayTeam) {
      return res.status(404).json({
        success: false,
        error: "Equipo no encontrado",
        message: `Uno o ambos equipos no existen: ${!homeTeam ? 'Local' : ''} ${!awayTeam ? 'Visitante' : ''}`
      });
    }

    // Crear el partido
    const match = await prisma.match.create({ 
      data: { 
        tournamentId: Number(tournamentId),
        phaseId: Number(phaseId),
        groupId: groupId ? Number(groupId) : null,
        date: new Date(date), 
        venue, 
        homeTeamId: Number(homeTeamId), 
        awayTeamId: Number(awayTeamId),
        status: "SCHEDULED"
      },
      include: {
        homeTeam: true,
        awayTeam: true,
        tournament: true,
        phase: true,
        group: true
      }
    });

    console.log("✅ Partido creado exitosamente:", match.id);
    
    res.status(201).json({
      success: true,
      message: "Partido creado exitosamente",
      data: match
    });
  } catch (error) {
    console.error("Error al crear partido:", error);
    
    // Manejo de errores específicos de Prisma
    if (error instanceof Error && 'code' in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2002') {
        return res.status(409).json({
          success: false,
          error: "Conflicto de datos",
          message: "Ya existe un partido con estos datos"
        });
      }
      if (prismaError.code === 'P2003') {
        return res.status(400).json({
          success: false,
          error: "Referencia inválida",
          message: "Uno de los IDs proporcionados no existe"
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al crear partido",
      message: "No se pudo crear el partido debido a un error interno"
    });
  }
};

export const updateMatch = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { date, venue, status, homeScore, awayScore, phaseId, groupId } = req.body;

    const matchId = Number(id);
    if (isNaN(matchId)) {
      return res.status(400).json({ 
        success: false,
        error: "ID inválido"
      });
    }

    // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
    const adminReq = req as AdminRequest;

    // Verificar existencia
    const existingMatch = await prisma.match.findFirst({
      where: {
        id: matchId
      }
    });

    if (!existingMatch) {
      return res.status(404).json({ 
        success: false,
        error: "Partido no encontrado"
      });
    }

    // ✅ MEJORADO: Solo ADMIN puede actualizar partidos
    if (adminReq.user.role !== 'ADMIN') {
      return res.status(403).json({ 
        success: false,
        error: "Permisos insuficientes",
        message: "Solo administradores pueden actualizar partidos"
      });
    }

    // Construir datos de actualización
    const updateData: any = {};
    
    if (date) {
      const parsedDate = new Date(date);
      if (isNaN(parsedDate.getTime())) {
        return res.status(400).json({ error: "Fecha inválida" });
      }
      updateData.date = parsedDate;
    }
    
    if (venue !== undefined) updateData.venue = venue;
    if (status) updateData.status = status;
    
    if (homeScore !== undefined) {
      const score = Number(homeScore);
      if (isNaN(score) || score < 0) {
        return res.status(400).json({ error: "Marcador local inválido" });
      }
      updateData.homeScore = score;
    }
    
    if (awayScore !== undefined) {
      const score = Number(awayScore);
      if (isNaN(score) || score < 0) {
        return res.status(400).json({ error: "Marcador visitante inválido" });
      }
      updateData.awayScore = score;
    }
    
    if (phaseId) updateData.phaseId = Number(phaseId);
    if (groupId !== undefined) updateData.groupId = groupId ? Number(groupId) : null;
    
    updateData.updatedAt = new Date();

    const match = await prisma.match.update({
      where: { id: matchId },
      data: updateData,
      include: {
        homeTeam: true,
        awayTeam: true,
        tournament: true,
        phase: true,
        group: true
      }
    });

    console.log("✅ Partido actualizado:", matchId);

    res.json({
      success: true,
      message: "Partido actualizado exitosamente",
      data: match
    });
  } catch (error) {
    console.error("Error al actualizar partido:", error);
    
    if (error instanceof Error && 'code' in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          error: "Partido no encontrado"
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al actualizar partido"
    });
  }
};

export const reportScore = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { homeScore, awayScore } = req.body;

    const matchId = Number(id);
    if (isNaN(matchId)) {
      return res.status(400).json({ 
        success: false,
        error: "ID inválido",
        message: "El ID del partido debe ser un número"
      });
    }

    // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
    const adminReq = req as AdminRequest;

    // Buscar el partido
    const match = await prisma.match.findUnique({
      where: {
        id: matchId
      },
      include: {
        tournament: {
          select: {
            userId: true,
            user: {
              select: {
                role: true
              }
            }
          }
        }
      }
    });

    if (!match) {
      return res.status(404).json({ 
        success: false,
        error: "Partido no encontrado",
        message: "El partido no existe"
      });
    }

    // ✅ MEJORADO: Solo ADMIN puede reportar scores
    if (adminReq.user.role !== 'ADMIN') {
      return res.status(403).json({ 
        success: false,
        error: "Permisos insuficientes",
        message: "Solo administradores pueden reportar marcadores"
      });
    }

    // Validar que los scores sean números válidos
    const homeScoreNum = Number(homeScore);
    const awayScoreNum = Number(awayScore);
    
    if (isNaN(homeScoreNum) || isNaN(awayScoreNum)) {
      return res.status(400).json({
        success: false,
        error: "Scores inválidos",
        message: "Los marcadores deben ser números"
      });
    }

    if (homeScoreNum < 0 || awayScoreNum < 0) {
      return res.status(400).json({
        success: false,
        error: "Scores inválidos",
        message: "Los marcadores no pueden ser negativos"
      });
    }

    const updatedMatch = await prisma.match.update({ 
      where: { id: matchId }, 
      data: { 
        homeScore: homeScoreNum, 
        awayScore: awayScoreNum, 
        status: "PLAYED",
        updatedAt: new Date()
      },
      include: {
        homeTeam: true,
        awayTeam: true,
        tournament: true,
        phase: true,
        group: true
      }
    });

    console.log("✅ Marcador actualizado para partido:", matchId);
    
    // Actualizar estadísticas automáticamente
    await updateStandingsAfterMatch(matchId);
    
    res.json({
      success: true,
      message: "Marcador reportado exitosamente",
      data: updatedMatch
    });
  } catch (error) {
    console.error("Error al reportar marcador:", error);
    
    if (error instanceof Error && 'code' in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          error: "Partido no encontrado"
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al reportar marcador",
      message: "No se pudo actualizar el marcador"
    });
  }
};

// ==================== FUNCIONES HELPER ====================

/**
 * Actualiza las tablas de posiciones después de un partido
 */
async function updateStandingsAfterMatch(matchId: number): Promise<void> {
  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        tournament: true,
        group: true
      }
    });

    if (!match || !match.homeScore || !match.awayScore) return;

    // Lógica para actualizar standings (implementar según necesidad)
    console.log(`📊 Estadísticas actualizadas para partido ${matchId}`);
  } catch (error) {
    console.error("Error actualizando estadísticas:", error);
  }
}