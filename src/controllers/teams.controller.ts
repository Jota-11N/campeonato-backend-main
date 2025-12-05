// controllers/teams.controller.ts - ACTUALIZADO PARA SISTEMA DUAL
import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { AuthRequest, AdminRequest, UserRequest } from "../types/express";

// ==================== RUTAS PÚBLICAS ====================

/**
 * 📋 Listar equipos (público)
 */
export const list = async (req: Request, res: Response) => {
  try {
    // ✅ CAMBIO: Usar AuthRequest para verificar autenticación opcional
    const authReq = req as AuthRequest;
    
    let whereCondition: any = {};
    
    // Lógica de permisos según sistema dual:
    if (authReq.user) {
      if (authReq.user.role === 'ADMIN') {
        // ADMIN ve todos los equipos - sin filtro
      } else if (authReq.user.role === 'USER') {
        // USER normal ve solo sus equipos
        whereCondition.userId = authReq.user.id;
      }
    } else {
      // Usuario no autenticado - mostrar algunos equipos públicos
      // En tu esquema actual, no hay campo 'isPublic' en Team
      // Podrías mostrar equipos sin usuario (userId: null) o todos con datos limitados
      whereCondition.userId = null; // Mostrar equipos sin dueño específico
    }

    const teams = await prisma.team.findMany({
      where: whereCondition,
      include: {
        categories: {
          include: { 
            category: {
              include: {
                tournament: {
                  select: {
                    id: true,
                    name: true,
                    isPublic: true
                  }
                }
              }
            } 
          },
        },
        players: {
          include: {
            player: true
          }
        },
        _count: {
          select: {
            players: true,
            categories: true,
            homeMatches: true,
            awayMatches: true
          }
        }
      },
      orderBy: { id: "desc" },
    });
    
    // Formatear respuesta
    const formattedTeams = teams.map(team => ({
      id: team.id,
      name: team.name,
      shortName: team.shortName,
      logo: team.logo,
      description: team.description,
      foundedYear: team.foundedYear,
      city: team.city,
      categories: team.categories.map(tc => ({
        id: tc.category.id,
        name: tc.category.name,
        tournament: tc.category.tournament
      })),
      playerCount: team._count.players,
      matchCount: team._count.homeMatches + team._count.awayMatches,
      isOwnedByUser: authReq.user ? team.userId === authReq.user.id : false,
      canEdit: authReq.user ? (
        authReq.user.role === 'ADMIN' || team.userId === authReq.user.id
      ) : false
    }));
    
    res.json({
      success: true,
      data: formattedTeams,
      count: formattedTeams.length,
      viewerInfo: {
        isAuthenticated: !!authReq.user,
        isAdmin: authReq.user?.role === 'ADMIN',
        canCreateTeam: authReq.user?.role === 'ADMIN' // Solo ADMIN puede crear equipos
      }
    });
  } catch (error) {
    console.error("❌ Error al listar equipos:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al listar equipos" 
    });
  }
};

/**
 * 👥 Obtener jugadores de un equipo (público)
 */
export const getTeamPlayers = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    
    // ✅ CAMBIO: Usar AuthRequest
    const authReq = req as AuthRequest;

    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        error: "ID de equipo inválido" 
      });
    }

    // Verificar que el equipo existe
    const team = await prisma.team.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        shortName: true,
        logo: true,
        userId: true
      }
    });

    if (!team) {
      return res.status(404).json({ 
        success: false,
        error: "Equipo no encontrado" 
      });
    }

    // Verificar permisos de visualización
    const canViewTeam = authReq.user?.role === 'ADMIN' || 
                       team.userId === null || 
                       team.userId === authReq.user?.id;

    if (!canViewTeam) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para ver este equipo" 
      });
    }

    const players = await prisma.playerTeam.findMany({
      where: { teamId: id },
      include: { 
        player: true 
      },
      orderBy: {
        player: {
          firstName: 'asc'
        }
      }
    });

    const response = {
      success: true,
      data: {
        id: team.id,
        name: team.name,
        shortName: team.shortName,
        logo: team.logo,
        players: players.map((p) => ({
          id: p.player.id,
          firstName: p.player.firstName,
          lastName: p.player.lastName,
          position: p.player.position,
          number: p.player.number,
          birthDate: p.player.birthDate,
          height: p.player.height,
          weight: p.player.weight
        })),
        totalPlayers: players.length
      },
      viewerInfo: {
        canManagePlayers: authReq.user ? (
          authReq.user.role === 'ADMIN' || team.userId === authReq.user.id
        ) : false
      }
    };

    res.json(response);
  } catch (error) {
    console.error("❌ Error al obtener jugadores:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener jugadores del equipo" 
    });
  }
};

// ==================== RUTAS DE ADMINISTRACIÓN ====================

/**
 * ➕ Crear nuevo equipo (solo ADMIN)
 */
export const create = async (req: Request, res: Response) => {
  try {
    const { name, shortName, logo, description, foundedYear, city, categoryId } = req.body;
    
    // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
    const adminReq = req as AdminRequest;

    if (!name || name.trim() === '') {
      return res.status(400).json({ 
        success: false,
        error: "El nombre del equipo es requerido" 
      });
    }

    if (name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: "El nombre del equipo debe tener al menos 2 caracteres"
      });
    }

    // Preparar datos del equipo
    const teamData: any = { 
      name: name.trim(), 
      shortName: shortName?.trim(), 
      logo,
      description: description?.trim(),
      foundedYear: foundedYear ? parseInt(foundedYear) : null,
      city: city?.trim(),
      userId: adminReq.user.id // Siempre asignar al ADMIN que crea
    };

    // Verificar si ya existe un equipo con el mismo nombre (opcional)
    const existingTeam = await prisma.team.findFirst({
      where: { 
        name: name.trim(),
        userId: adminReq.user.id 
      }
    });

    if (existingTeam) {
      return res.status(400).json({ 
        success: false,
        error: "Ya tienes un equipo con ese nombre" 
      });
    }

    const team = await prisma.team.create({
      data: teamData,
    });

    // Asociar a categoría si se proporcionó categoryId
    if (categoryId && !isNaN(Number(categoryId))) {
      try {
        // Verificar que la categoría existe
        const category = await prisma.category.findUnique({
          where: { id: Number(categoryId) }
        });

        if (category) {
          await prisma.teamCategory.create({
            data: {
              teamId: team.id,
              categoryId: Number(categoryId),
            },
          });
        }
      } catch (tournamentError) {
        console.warn("⚠️ No se pudo asociar el equipo a la categoría:", tournamentError);
      }
    }

    // Obtener equipo completo para respuesta
    const createdTeam = await prisma.team.findUnique({
      where: { id: team.id },
      include: {
        categories: {
          include: { category: true }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: "Equipo creado exitosamente",
      data: createdTeam
    });
  } catch (error) {
    console.error("❌ Error al crear equipo:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2002') {
        return res.status(400).json({ 
          success: false,
          error: "Ya existe un equipo con ese nombre" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al crear equipo" 
    });
  }
};

/**
 * ✏️ Actualizar equipo (solo ADMIN o dueño)
 */
export const updateTeam = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { name, shortName, logo, description, foundedYear, city, categoryId } = req.body;
    
    // ✅ CAMBIO: Usar AdminRequest
    const adminReq = req as AdminRequest;

    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        error: "ID de equipo inválido" 
      });
    }

    // Verificar que el equipo existe
    const existingTeam = await prisma.team.findUnique({
      where: { id }
    });

    if (!existingTeam) {
      return res.status(404).json({ 
        success: false,
        error: "Equipo no encontrado" 
      });
    }

    // Verificar permisos: Solo ADMIN o dueño puede actualizar
    const canUpdate = adminReq.user.role === 'ADMIN' || existingTeam.userId === adminReq.user.id;

    if (!canUpdate) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para editar este equipo" 
      });
    }

    // Preparar datos de actualización
    const updateData: any = {};
    if (name !== undefined) updateData.name = name.trim();
    if (shortName !== undefined) updateData.shortName = shortName?.trim();
    if (logo !== undefined) updateData.logo = logo;
    if (description !== undefined) updateData.description = description?.trim();
    if (foundedYear !== undefined) updateData.foundedYear = foundedYear ? parseInt(foundedYear) : null;
    if (city !== undefined) updateData.city = city?.trim();
    
    // Solo ADMIN puede cambiar el userId
    if (adminReq.user.role === 'ADMIN' && req.body.userId) {
      updateData.userId = parseInt(req.body.userId);
    }

    const team = await prisma.team.update({
      where: { id },
      data: updateData,
    });

    // Manejar relación con categoría si se proporciona
    if (categoryId !== undefined) {
      // Eliminar categorías existentes
      await prisma.teamCategory.deleteMany({ where: { teamId: id } });
      
      if (categoryId && !isNaN(Number(categoryId))) {
        const cId = Number(categoryId);
        const category = await prisma.category.findUnique({ where: { id: cId } });
        
        if (category) {
          await prisma.teamCategory.create({
            data: { teamId: id, categoryId: cId },
          });
        }
      }
    }

    res.json({
      success: true,
      message: "Equipo actualizado exitosamente",
      data: team
    });
  } catch (error) {
    console.error("❌ Error al editar equipo:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          error: "Equipo no encontrado" 
        });
      }
      if (prismaError.code === 'P2002') {
        return res.status(400).json({ 
          success: false,
          error: "Ya existe un equipo con ese nombre" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al editar equipo" 
    });
  }
};

/**
 * 🗑️ Eliminar equipo (solo ADMIN o dueño)
 */
export const deleteTeam = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    
    // ✅ CAMBIO: Usar AdminRequest
    const adminReq = req as AdminRequest;

    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        error: "ID de equipo inválido" 
      });
    }

    // Verificar que el equipo existe
    const existingTeam = await prisma.team.findUnique({
      where: { id }
    });

    if (!existingTeam) {
      return res.status(404).json({ 
        success: false,
        error: "Equipo no encontrado" 
      });
    }

    // Verificar permisos
    const canDelete = adminReq.user.role === 'ADMIN' || existingTeam.userId === adminReq.user.id;

    if (!canDelete) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para eliminar este equipo" 
      });
    }

    // Eliminar en transacción para mantener integridad
    await prisma.$transaction(async (tx) => {
      // Eliminar relaciones con jugadores
      await tx.playerTeam.deleteMany({ 
        where: { teamId: id } 
      });
      
      // Eliminar relaciones con categorías
      await tx.teamCategory.deleteMany({ 
        where: { teamId: id } 
      });
      
      // Actualizar partidos que involucran este equipo
      await tx.match.updateMany({
        where: { homeTeamId: id },
        data: { homeTeamId: id }
      });
      
      await tx.match.updateMany({
        where: { awayTeamId: id },
        data: { awayTeamId: id }
      });
      
      // Eliminar equipos seguidos
      await tx.teamFollow.deleteMany({
        where: { teamId: id }
      });
      
      // Finalmente eliminar el equipo
      await tx.team.delete({ 
        where: { id } 
      });
    });

    res.json({ 
      success: true,
      message: "Equipo eliminado correctamente",
      deletedId: id 
    });
  } catch (error) {
    console.error("❌ Error al eliminar equipo:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          error: "Equipo no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al eliminar equipo" 
    });
  }
};

/**
 * ➕ Agregar jugador al equipo (solo ADMIN o dueño)
 */
export const addPlayerToTeam = async (req: Request, res: Response) => {
  try {
    const teamId = Number(req.params.id);
    const { playerId } = req.body;
    
    // ✅ CAMBIO: Usar AdminRequest
    const adminReq = req as AdminRequest;

    if (isNaN(teamId) || isNaN(Number(playerId))) {
      return res.status(400).json({ 
        success: false,
        error: "IDs inválidos" 
      });
    }

    // Verificar que el equipo existe
    const team = await prisma.team.findUnique({
      where: { id: teamId }
    });

    if (!team) {
      return res.status(404).json({ 
        success: false,
        error: "Equipo no encontrado" 
      });
    }

    // Verificar permisos
    const canManage = adminReq.user.role === 'ADMIN' || team.userId === adminReq.user.id;

    if (!canManage) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para gestionar este equipo" 
      });
    }

    // Verificar que el jugador existe
    const player = await prisma.player.findUnique({
      where: { id: Number(playerId) }
    });

    if (!player) {
      return res.status(404).json({ 
        success: false,
        error: "Jugador no encontrado" 
      });
    }

    // Verificar si ya está en el equipo
    const existingRelation = await prisma.playerTeam.findFirst({
      where: {
        teamId,
        playerId: Number(playerId)
      }
    });

    if (existingRelation) {
      return res.status(400).json({ 
        success: false,
        error: "El jugador ya está en este equipo" 
      });
    }

    const playerTeam = await prisma.playerTeam.create({
      data: {
        teamId,
        playerId: Number(playerId),
      },
      include: {
        player: true,
        team: {
          select: {
            id: true,
            name: true,
            shortName: true
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: "Jugador agregado al equipo exitosamente",
      data: playerTeam
    });
  } catch (error) {
    console.error("❌ Error al agregar jugador al equipo:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2003') {
        return res.status(400).json({ 
          success: false,
          error: "Equipo o jugador no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al agregar jugador al equipo" 
    });
  }
};

// src/controllers/teams.controller.ts - AGREGAR AL FINAL
export const getTeamById = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const authReq = req as any;
    
    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        error: "ID de equipo inválido" 
      });
    }

    const team = await prisma.team.findUnique({
      where: { id },
      include: {
        categories: {
          include: { 
            category: {
              include: {
                tournament: {
                  select: {
                    id: true,
                    name: true,
                    isPublic: true
                  }
                }
              }
            } 
          },
        },
        players: {
          include: {
            player: true
          }
        },
        _count: {
          select: {
            players: true,
            categories: true,
            homeMatches: true,
            awayMatches: true
          }
        }
      }
    });

    if (!team) {
      return res.status(404).json({ 
        success: false,
        error: "Equipo no encontrado" 
      });
    }

    // Verificar permisos
    const canViewTeam = authReq.user?.role === 'ADMIN' || 
                       team.userId === null || 
                       team.userId === authReq.user?.id;

    if (!canViewTeam) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para ver este equipo" 
      });
    }

    res.json({
      success: true,
      data: {
        id: team.id,
        name: team.name,
        shortName: team.shortName,
        logo: team.logo,
        description: team.description,
        foundedYear: team.foundedYear,
        city: team.city,
        categories: team.categories.map(tc => ({
          id: tc.category.id,
          name: tc.category.name,
          tournament: tc.category.tournament
        })),
        players: team.players.map(p => ({
          id: p.player.id,
          firstName: p.player.firstName,
          lastName: p.player.lastName,
          position: p.player.position,
          number: p.player.number
        })),
        stats: {
          players: team._count.players,
          matches: team._count.homeMatches + team._count.awayMatches
        },
        isOwnedByUser: authReq.user ? team.userId === authReq.user.id : false,
        canEdit: authReq.user ? (
          authReq.user.role === 'ADMIN' || team.userId === authReq.user.id
        ) : false
      }
    });
  } catch (error) {
    console.error("❌ Error al obtener equipo:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener equipo" 
    });
  }
};

// controllers/teams.controller.ts - AGREGAR AL FINAL

// Agregar equipo a categoría
export const addTeamToCategory = async (req: Request, res: Response) => {
  try {
    const { teamId, categoryId } = req.params;
    const adminReq = req as AdminRequest;

    // Validar que el equipo existe
    const team = await prisma.team.findUnique({
      where: { id: parseInt(teamId) }
    });

    if (!team) {
      return res.status(404).json({
        success: false,
        error: "Equipo no encontrado"
      });
    }

    // Validar que la categoría existe
    const category = await prisma.category.findUnique({
      where: { id: parseInt(categoryId) },
      include: {
        tournament: true
      }
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        error: "Categoría no encontrada"
      });
    }

    // Verificar que el usuario es ADMIN o creador del torneo
    const canManage = adminReq.user.role === 'ADMIN' || 
                     category.tournament.userId === adminReq.user.id;

    if (!canManage) {
      return res.status(403).json({
        success: false,
        error: "No tienes permisos para gestionar esta categoría"
      });
    }

    // Verificar que el equipo no esté ya en la categoría
    const existingAssociation = await prisma.teamCategory.findFirst({
      where: {
        teamId: parseInt(teamId),
        categoryId: parseInt(categoryId)
      }
    });

    if (existingAssociation) {
      return res.status(400).json({
        success: false,
        error: "El equipo ya está en esta categoría"
      });
    }

    // Crear la asociación
    const teamCategory = await prisma.teamCategory.create({
      data: {
        teamId: parseInt(teamId),
        categoryId: parseInt(categoryId)
      },
      include: {
        team: true,
        category: {
          include: {
            tournament: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: "Equipo agregado a la categoría exitosamente",
      data: {
        id: teamCategory.id,
        team: teamCategory.team,
        category: teamCategory.category,
        joinedAt: teamCategory.joinedAt
      }
    });

  } catch (error) {
    console.error("❌ Error agregando equipo a categoría:", error);
    res.status(500).json({
      success: false,
      error: "Error al agregar equipo a la categoría"
    });
  }
};

// Remover equipo de categoría
export const removeTeamFromCategory = async (req: Request, res: Response) => {
  try {
    const { teamId, categoryId } = req.params;
    const adminReq = req as AdminRequest;

    // Buscar la asociación
    const teamCategory = await prisma.teamCategory.findFirst({
      where: {
        teamId: parseInt(teamId),
        categoryId: parseInt(categoryId)
      },
      include: {
        category: {
          include: {
            tournament: true
          }
        }
      }
    });

    if (!teamCategory) {
      return res.status(404).json({
        success: false,
        error: "El equipo no está en esta categoría"
      });
    }

    // Verificar permisos
    const canManage = adminReq.user.role === 'ADMIN' || 
                     teamCategory.category.tournament.userId === adminReq.user.id;

    if (!canManage) {
      return res.status(403).json({
        success: false,
        error: "No tienes permisos para remover equipos de esta categoría"
      });
    }

    // Eliminar la asociación
    await prisma.teamCategory.delete({
      where: {
        id: teamCategory.id
      }
    });

    res.json({
      success: true,
      message: "Equipo removido de la categoría exitosamente",
      data: {
        teamId: parseInt(teamId),
        categoryId: parseInt(categoryId)
      }
    });

  } catch (error) {
    console.error("❌ Error removiendo equipo de categoría:", error);
    res.status(500).json({
      success: false,
      error: "Error al remover equipo de la categoría"
    });
  }
};

// Obtener equipos por categoría
export const getTeamsByCategory = async (req: Request, res: Response) => {
  try {
    const { categoryId } = req.params;
    const authReq = req as AuthRequest;

    // Verificar que la categoría existe
    const category = await prisma.category.findUnique({
      where: { id: parseInt(categoryId) },
      include: {
        tournament: {
          select: {
            id: true,
            name: true,
            isPublic: true,
            userId: true
          }
        }
      }
    });

    if (!category) {
      return res.status(404).json({
        success: false,
        error: "Categoría no encontrada"
      });
    }

    // Verificar permisos para ver la categoría
    const canView = category.tournament.isPublic || 
                   (authReq.user && (
                     authReq.user.role === 'ADMIN' || 
                     category.tournament.userId === authReq.user.id
                   ));

    if (!canView) {
      return res.status(403).json({
        success: false,
        error: "No tienes permisos para ver esta categoría"
      });
    }

    // Obtener equipos de la categoría
    const teamCategories = await prisma.teamCategory.findMany({
      where: {
        categoryId: parseInt(categoryId)
      },
      include: {
        team: {
          include: {
            _count: {
              select: {
                players: true,
                homeMatches: true,
                awayMatches: true
              }
            }
          }
        }
      },
      orderBy: {
        joinedAt: 'desc'
      }
    });

    const formattedTeams = teamCategories.map(tc => ({
      id: tc.id, // ID del teamCategory
      teamId: tc.team.id,
      team: {
        id: tc.team.id,
        name: tc.team.name,
        shortName: tc.team.shortName,
        logo: tc.team.logo,
        city: tc.team.city,
        description: tc.team.description,
        foundedYear: tc.team.foundedYear,
        stats: {
          players: tc.team._count.players,
          matches: tc.team._count.homeMatches + tc.team._count.awayMatches
        }
      },
      joinedAt: tc.joinedAt
    }));

    res.json({
      success: true,
      data: formattedTeams,
      count: formattedTeams.length,
      category: {
        id: category.id,
        name: category.name,
        sportType: category.sportType
      }
    });

  } catch (error) {
    console.error("❌ Error obteniendo equipos por categoría:", error);
    res.status(500).json({
      success: false,
      error: "Error al obtener equipos de la categoría"
    });
  }
};