// controllers/tournaments.controller.ts - MODIFICADO PARA QUE CADA ADMIN SOLO GESTIONE SUS RECURSOS
import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { AuthRequest, AdminRequest, UserRequest } from "../types/express";

// ==================== RUTAS PÚBLICAS ====================

export const getTournaments = async (req: Request, res: Response) => {
  try {
    // ✅ CAMBIO: Usar AuthRequest para verificar autenticación opcional
    const authReq = req as AuthRequest;
    
    let whereCondition: any = {};
    
    // Lógica de permisos según sistema dual:
    if (authReq.user) {
      if (authReq.user.role === 'ADMIN') {
        // ✅ CAMBIO IMPORTANTE: ADMIN solo ve SUS torneos + torneos públicos
        whereCondition = {
          OR: [
            { userId: authReq.user.id }, // Solo sus torneos
            { isPublic: true }           // + torneos públicos
          ]
        };
      } else if (authReq.user.role === 'USER') {
        // USER ve sus torneos + públicos
        whereCondition = {
          OR: [
            { userId: authReq.user.id },
            { isPublic: true }
          ]
        };
      }
    } else {
      // Usuario no autenticado - solo torneos públicos
      whereCondition = { isPublic: true };
    }

    const tournaments = await prisma.tournament.findMany({
      where: whereCondition,
      include: {
        categories: {
          include: {
            _count: {
              select: {
                teams: true,
                phases: true
              }
            }
          }
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true
          }
        },
        _count: {
          select: {
            matches: true,
            followers: true,
            likes: true,
            news: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    // Formatear respuesta
    const formattedTournaments = tournaments.map(tournament => ({
      id: tournament.id,
      name: tournament.name,
      description: tournament.description,
      type: tournament.type,
      sportType: tournament.sportType,
      status: tournament.status,
      startDate: tournament.startDate,
      endDate: tournament.endDate,
      location: tournament.location,
      isPublic: tournament.isPublic,
      createdAt: tournament.createdAt,
      user: tournament.user,
      categoryCount: tournament.categories.length,
      matchCount: tournament._count.matches,
      followerCount: tournament._count.followers,
      likeCount: tournament._count.likes,
      newsCount: tournament._count.news,
      isOwnedByUser: authReq.user ? tournament.userId === authReq.user.id : false,
      // ✅ CAMBIO: Solo puede editar si es el dueño (no cualquier ADMIN)
      canEdit: authReq.user ? tournament.userId === authReq.user.id : false
    }));

    res.json({
      success: true,
      data: formattedTournaments,
      count: formattedTournaments.length,
      viewerInfo: {
        isAuthenticated: !!authReq.user,
        isAdmin: authReq.user?.role === 'ADMIN',
        canCreateTournament: authReq.user?.role === 'ADMIN' // Solo ADMIN puede crear torneos
      }
    });
  } catch (error) {
    console.error("Error fetching tournaments:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener torneos" 
    });
  }
};

export const getTournament = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const tournamentId = parseInt(id);
    
    // ✅ CAMBIO: Usar AuthRequest
    const authReq = req as AuthRequest;

    if (isNaN(tournamentId)) {
      return res.status(400).json({ 
        success: false,
        error: "ID de torneo inválido" 
      });
    }

    // Verificar permisos primero
    const tournament = await prisma.tournament.findUnique({
      where: { id: tournamentId },
      select: {
        id: true,
        name: true,
        userId: true,
        isPublic: true
      }
    });

    if (!tournament) {
      return res.status(404).json({ 
        success: false,
        error: "Torneo no encontrado" 
      });
    }

    // ✅ CAMBIO IMPORTANTE: ADMIN solo puede ver SUS torneos o torneos públicos
    let canViewTournament = false;
    
    if (tournament.isPublic) {
      canViewTournament = true; // Cualquiera puede ver públicos
    } else if (authReq.user) {
      // Solo el dueño puede ver sus torneos privados
      canViewTournament = tournament.userId === authReq.user.id;
    }

    if (!canViewTournament) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para ver este torneo" 
      });
    }

    // Obtener torneo completo con todos los datos
    const tournamentDetails = await prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        categories: {
          include: {
            phases: {
              include: {
                groups: {
                  include: {
                    _count: {
                      select: {
                        standings: true
                      }
                    }
                  }
                },
                matches: {
                  include: {
                    homeTeam: true,
                    awayTeam: true,
                    group: true
                  },
                  orderBy: {
                    date: 'asc'
                  },
                  take: 10 // Limitar partidos para no sobrecargar
                }
              }
            },
            teams: {
              include: {
                team: true
              },
              take: 10 // Limitar equipos
            },
            standings: {
              include: {
                team: true
              },
              orderBy: {
                points: 'desc'
              },
              take: 5 // Solo top 5
            }
          }
        },
        news: {
          where: {
            OR: [
              { isPublic: true },
              authReq.user ? { userId: authReq.user.id } : { isPublic: false }
            ]
          },
          orderBy: {
            createdAt: 'desc'
          },
          take: 5
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true
          }
        },
        _count: {
          select: {
            followers: true,
            likes: true,
            matches: true,
            news: true
          }
        }
      }
    });

    if (!tournamentDetails) {
      return res.status(404).json({ 
        success: false,
        error: "Torneo no encontrado" 
      });
    }

    res.json({
      success: true,
      data: tournamentDetails,
      viewerInfo: {
        isAuthenticated: !!authReq.user,
        isAdmin: authReq.user?.role === 'ADMIN',
        isTournamentOwner: tournament.userId === authReq.user?.id,
        // ✅ CAMBIO: Solo puede gestionar si es el dueño
        canManage: authReq.user ? tournament.userId === authReq.user.id : false
      }
    });
  } catch (error) {
    console.error("Error fetching tournament:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener torneo" 
    });
  }
};

// ==================== RUTAS DE ADMINISTRACIÓN ====================

export const createTournament = async (req: Request, res: Response) => {
  try {
    const {
      name,
      description,
      type,
      sportType,
      phaseType,
      maxSports,
      startDate,
      endDate,
      location,
      isPublic = true,
      categories
    } = req.body;
    
    // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
    const adminReq = req as AdminRequest;

    // Validaciones básicas
    if (!name || !type) {
      return res.status(400).json({ 
        success: false,
        error: "Nombre y tipo son requeridos" 
      });
    }

    if (name.trim().length < 3) {
      return res.status(400).json({
        success: false,
        error: "El nombre del torneo debe tener al menos 3 caracteres"
      });
    }

    // Validar tipo de torneo
    if (!['SINGLE_CATEGORY', 'MULTI_CATEGORY'].includes(type)) {
      return res.status(400).json({
        success: false,
        error: "Tipo de torneo inválido. Debe ser SINGLE_CATEGORY o MULTI_CATEGORY"
      });
    }

    // Validar categorías para MULTI_CATEGORY
    if (type === 'MULTI_CATEGORY') {
      if (!categories || !Array.isArray(categories) || categories.length === 0) {
        return res.status(400).json({
          success: false,
          error: "Los torneos multi-categoría requieren al menos una categoría"
        });
      }
      
      // Validar cada categoría
      for (const [index, cat] of categories.entries()) {
        if (!cat.name || cat.name.trim().length < 2) {
          return res.status(400).json({
            success: false,
            error: `La categoría ${index + 1} debe tener un nombre de al menos 2 caracteres`
          });
        }
        
        if (!cat.sportType) {
          return res.status(400).json({
            success: false,
            error: `La categoría "${cat.name}" debe tener un tipo de deporte`
          });
        }
      }
      
      // Validar que no haya más de 3 categorías
      if (categories.length > 3) {
        return res.status(400).json({
          success: false,
          error: "Los torneos multi-categoría pueden tener máximo 3 categorías"
        });
      }
      
      // Validar que maxSports coincida
      if (maxSports !== categories.length) {
        return res.status(400).json({
          success: false,
          error: `maxSports (${maxSports}) debe coincidir con el número de categorías (${categories.length})`
        });
      }
    }

    // Validar maxSports para MULTI_CATEGORY
    if (type === 'MULTI_CATEGORY' && (!maxSports || maxSports < 2 || maxSports > 3)) {
      return res.status(400).json({
        success: false,
        error: "Para torneos multi-categoría, maxSports debe ser 2 o 3"
      });
    }

    // Validar sportType para SINGLE_CATEGORY
    if (type === 'SINGLE_CATEGORY' && !sportType) {
      return res.status(400).json({
        success: false,
        error: "Para torneos de una categoría, el tipo de deporte es requerido"
      });
    }

    // Crear el torneo
    const tournament = await prisma.tournament.create({
      data: {
        name: name.trim(),
        description: description?.trim(),
        type,
        sportType: type === 'SINGLE_CATEGORY' ? sportType : null,
        phaseType: type === 'SINGLE_CATEGORY' ? phaseType : null,
        maxSports: type === 'MULTI_CATEGORY' ? maxSports : null,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        location: location?.trim(),
        isPublic: Boolean(isPublic),
        status: 'PLANNING',
        userId: adminReq.user.id, // ✅ Asignar automáticamente al ADMIN que lo crea
        // Crear categorías según el tipo
        categories: type === 'MULTI_CATEGORY' ? {
          create: categories.map((cat: any, index: number) => ({
            name: cat.name?.trim() || `Categoría ${index + 1}`,
            sportType: cat.sportType || 'FOOTBALL',
            description: cat.description?.trim(),
            // Crear fase inicial para cada categoría
            phases: {
              create: [{
                name: "Fase Principal",
                phaseType: cat.phaseType || "LEAGUE",
                order: 1
              }]
            }
          }))
        } : type === 'SINGLE_CATEGORY' ? {
          create: [{
            name: name.trim(),
            sportType: sportType,
            description: description?.trim(),
            phases: {
              create: [{
                name: phaseType === 'LEAGUE' ? 'Liga' : 
                       phaseType === 'KNOCKOUT' ? 'Eliminatoria' : 'Fase de Grupos',
                phaseType: phaseType || 'LEAGUE',
                order: 1
              }]
            }
          }]
        } : undefined
      },
      include: {
        categories: {
          include: {
            phases: true
          }
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true
          }
        }
      }
    });

    res.status(201).json({
      success: true,
      message: "Torneo creado exitosamente",
      data: tournament
    });
  } catch (error) {
    console.error("Error creating tournament:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2002') {
        return res.status(400).json({ 
          success: false,
          error: "Ya existe un torneo con ese nombre para este usuario" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al crear torneo" 
    });
  }
};

export const updateTournament = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const tournamentId = parseInt(id);
    const updateData = req.body;
    
    // ✅ CAMBIO: Usar AdminRequest
    const adminReq = req as AdminRequest;

    if (isNaN(tournamentId)) {
      return res.status(400).json({ 
        success: false,
        error: "ID de torneo inválido" 
      });
    }

    // Verificar que el torneo existe
    const existingTournament = await prisma.tournament.findUnique({
      where: { id: tournamentId }
    });

    if (!existingTournament) {
      return res.status(404).json({ 
        success: false,
        error: "Torneo no encontrado" 
      });
    }

    // ✅ CAMBIO IMPORTANTE: Solo el dueño puede actualizar (NO cualquier ADMIN)
    const canUpdate = existingTournament.userId === adminReq.user.id;

    if (!canUpdate) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para editar este torneo. Solo el creador puede editarlo." 
      });
    }

    // Limpiar y validar datos
    const cleanedData: any = {};
    
    if (updateData.name !== undefined) {
      if (updateData.name.trim().length < 3) {
        return res.status(400).json({
          success: false,
          error: "El nombre del torneo debe tener al menos 3 caracteres"
        });
      }
      cleanedData.name = updateData.name.trim();
    }
    
    if (updateData.description !== undefined) cleanedData.description = updateData.description?.trim();
    if (updateData.location !== undefined) cleanedData.location = updateData.location?.trim();
    if (updateData.isPublic !== undefined) cleanedData.isPublic = Boolean(updateData.isPublic);
    if (updateData.status !== undefined) cleanedData.status = updateData.status;
    
    if (updateData.startDate !== undefined) {
      cleanedData.startDate = updateData.startDate ? new Date(updateData.startDate) : null;
    }
    
    if (updateData.endDate !== undefined) {
      cleanedData.endDate = updateData.endDate ? new Date(updateData.endDate) : null;
    }

    // ❌ REMOVED: Solo el dueño puede editar, NO se puede transferir propiedad
    // if (adminReq.user.role === 'ADMIN' && updateData.userId) {
    //   cleanedData.userId = parseInt(updateData.userId);
    // }

    const tournament = await prisma.tournament.update({
      where: { id: tournamentId },
      data: cleanedData,
      include: {
        categories: {
          include: {
            phases: true
          }
        }
      }
    });

    res.json({
      success: true,
      message: "Torneo actualizado exitosamente",
      data: tournament
    });
  } catch (error) {
    console.error("Error updating tournament:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          error: "Torneo no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al actualizar torneo" 
    });
  }
};

export const deleteTournament = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const tournamentId = parseInt(id);
    
    // ✅ CAMBIO: Usar AdminRequest
    const adminReq = req as AdminRequest;

    if (isNaN(tournamentId)) {
      return res.status(400).json({ 
        success: false,
        error: "ID de torneo inválido" 
      });
    }

    // Verificar que el torneo existe
    const existingTournament = await prisma.tournament.findUnique({
      where: { id: tournamentId }
    });

    if (!existingTournament) {
      return res.status(404).json({ 
        success: false,
        error: "Torneo no encontrado" 
      });
    }

    // ✅ CAMBIO IMPORTANTE: Solo el dueño puede eliminar (NO cualquier ADMIN)
    const canDelete = existingTournament.userId === adminReq.user.id;

    if (!canDelete) {
      return res.status(403).json({ 
        success: false,
        error: "No tienes permisos para eliminar este torneo. Solo el creador puede eliminarlo." 
      });
    }

    // Verificar si hay partidos programados
    const upcomingMatches = await prisma.match.findMany({
      where: {
        tournamentId: tournamentId,
        status: 'SCHEDULED',
        date: {
          gte: new Date()
        }
      }
    });

    if (upcomingMatches.length > 0) {
      return res.status(400).json({
        success: false,
        error: "No se puede eliminar el torneo porque tiene partidos programados",
        upcomingMatches: upcomingMatches.length
      });
    }

    // Eliminar en transacción para mantener integridad
    await prisma.$transaction(async (tx) => {
      // Eliminar noticias relacionadas primero
      await tx.news.deleteMany({
        where: { tournamentId: tournamentId }
      });
      
      // Eliminar seguidores
      await tx.tournamentFollow.deleteMany({
        where: { tournamentId: tournamentId }
      });
      
      // Eliminar likes
      await tx.like.deleteMany({
        where: { tournamentId: tournamentId }
      });
      
      // Eliminar comentarios
      await tx.comment.deleteMany({
        where: { tournamentId: tournamentId }
      });
      
      // Finalmente eliminar el torneo (se eliminarán en cascada: categorías, fases, grupos, partidos, standings)
      await tx.tournament.delete({
        where: { id: tournamentId }
      });
    });

    res.json({
      success: true,
      message: "Torneo eliminado correctamente",
      deletedId: tournamentId
    });
  } catch (error) {
    console.error("Error deleting tournament:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          error: "Torneo no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al eliminar torneo" 
    });
  }
};