// controllers/users.controller.ts - ACTUALIZADO PARA SISTEMA DUAL
import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { AuthRequest, AdminRequest, UserRequest } from "../types/express";

// ==================== RUTAS COMPARTIDAS (ADMIN y USER) ====================

/**
 * 👤 Obtener perfil del usuario actual
 */
export const getProfile = async (req: Request, res: Response) => {
  try {
    // ✅ CAMBIO: Usar AuthRequest para acceso seguro
    const authReq = req as AuthRequest;
    
    if (!authReq.user) {
      return res.status(401).json({ 
        success: false,
        error: "Usuario no autenticado" 
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: authReq.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isEmailVerified: true,
        provider: true,
        profilePicture: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            players: true,
            teams: true,
            tournaments: true,
            followers: true,    // Cuántos seguidores tiene
            following: true,    // A cuántos sigue
            tournamentFollows: true, // Cuántos torneos sigue
            teamFollows: true   // Cuántos equipos sigue
          }
        }
      }
    });

    if (!user) {
      return res.status(404).json({ 
        success: false,
        error: "Usuario no encontrado" 
      });
    }

    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
        provider: user.provider,
        profilePicture: user.profilePicture,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        stats: {
          players: user._count.players,
          teams: user._count.teams,
          tournaments: user._count.tournaments,
          followers: user._count.followers,
          following: user._count.following,
          followedTournaments: user._count.tournamentFollows,
          followedTeams: user._count.teamFollows
        }
      },
      isAdmin: user.role === 'ADMIN'
    });
  } catch (error) {
    console.error("❌ Error al obtener perfil:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener perfil" 
    });
  }
};

/**
 * ✏️ Actualizar perfil del usuario
 */
export const updateProfile = async (req: Request, res: Response) => {
  try {
    // ✅ CAMBIO: Usar AuthRequest
    const authReq = req as AuthRequest;
    
    if (!authReq.user) {
      return res.status(401).json({ 
        success: false,
        error: "Usuario no autenticado" 
      });
    }

    const { name, profilePicture } = req.body;

    // Validaciones
    if (name !== undefined && (!name.trim() || name.trim().length < 2)) {
      return res.status(400).json({
        success: false,
        error: "El nombre debe tener al menos 2 caracteres"
      });
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name.trim();
    if (profilePicture !== undefined) updateData.profilePicture = profilePicture;

    const user = await prisma.user.update({
      where: { id: authReq.user.id },
      data: updateData,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isEmailVerified: true,
        provider: true,
        profilePicture: true,
        updatedAt: true
      }
    });

    res.json({
      success: true,
      message: "Perfil actualizado exitosamente",
      data: user
    });
  } catch (error) {
    console.error("❌ Error al actualizar perfil:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          error: "Usuario no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al actualizar perfil" 
    });
  }
};

// ==================== RUTAS PARA USUARIOS NORMALES (Front Office) ====================

/**
 * 🏆 Obtener torneos seguidos por el usuario
 */ 
export const getFollowedTournaments = async (req: Request, res: Response) => {
  try {
    // ✅ CAMBIO: Usar UserRequest para asegurar que es USER normal
    const userReq = req as UserRequest;

    const followedTournaments = await prisma.tournamentFollow.findMany({
      where: { userId: userReq.user.id },
      include: {
        tournament: {
          include: {
            categories: {
              select: {
                id: true,
                name: true,
                sportType: true,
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
                name: true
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
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    // Formatear respuesta
    const formattedData = followedTournaments.map(follow => ({
      id: follow.tournament.id,
      name: follow.tournament.name,
      description: follow.tournament.description,
      type: follow.tournament.type,
      status: follow.tournament.status,
      startDate: follow.tournament.startDate,
      endDate: follow.tournament.endDate,
      location: follow.tournament.location,
      isPublic: follow.tournament.isPublic,
      creator: follow.tournament.user,
      categories: follow.tournament.categories,
      stats: {
        matches: follow.tournament._count.matches,
        followers: follow.tournament._count.followers,
        likes: follow.tournament._count.likes,
        news: follow.tournament._count.news
      },
      followedAt: follow.createdAt
    }));

    res.json({
      success: true,
      data: formattedData,
      count: formattedData.length
    });
  } catch (error) {
    console.error("❌ Error al obtener torneos seguidos:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener torneos seguidos" 
    });
  }
};

/**
 * 📊 Obtener estadísticas del usuario (para Front Office)
 */
export const getUserStats = async (req: Request, res: Response) => {
  try {
    // ✅ CAMBIO: Usar UserRequest para asegurar que es USER normal
    const userReq = req as UserRequest;

    // Obtener estadísticas básicas
    const basicStats = await prisma.user.findUnique({
      where: { id: userReq.user.id },
      select: {
        _count: {
          select: {
            players: true,
            teams: true,
            tournaments: true,
            tournamentFollows: true,
            teamFollows: true
          }
        }
      }
    });

    if (!basicStats) {
      return res.status(404).json({ 
        success: false,
        error: "Usuario no encontrado" 
      });
    }

    // Obtener estadísticas de partidos
    const matchStats = await prisma.match.groupBy({
      by: ['status'],
      where: {
        OR: [
          { homeTeam: { userId: userReq.user.id } },
          { awayTeam: { userId: userReq.user.id } }
        ]
      },
      _count: true
    });

    // Calcular estadísticas adicionales
    const scheduledMatches = matchStats.find(m => m.status === 'SCHEDULED')?._count || 0;
    const playedMatches = matchStats.find(m => m.status === 'PLAYED')?._count || 0;

    res.json({
      success: true,
      data: {
        // Recursos creados
        players: basicStats._count.players,
        teams: basicStats._count.teams,
        tournaments: basicStats._count.tournaments,
        
        // Interacciones sociales
        followedTournaments: basicStats._count.tournamentFollows,
        followedTeams: basicStats._count.teamFollows,
        
        // Estadísticas de partidos
        totalMatches: scheduledMatches + playedMatches,
        scheduledMatches,
        playedMatches,
        
        // Calculados
        engagementScore: Math.round(
          (basicStats._count.tournamentFollows + basicStats._count.teamFollows) * 10
        )
      }
    });
  } catch (error) {
    console.error("❌ Error al obtener estadísticas:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al obtener estadísticas" 
    });
  }
};

/**
 * 🗑️ Eliminar cuenta de usuario (cada usuario elimina su propia cuenta)
 */
export const deleteAccount = async (req: Request, res: Response) => {
  try {
    // ✅ CAMBIO: Usar AuthRequest - cualquier usuario autenticado puede eliminar SU cuenta
    const authReq = req as AuthRequest;
    
    if (!authReq.user) {
      return res.status(401).json({ 
        success: false,
        error: "Usuario no autenticado" 
      });
    }

    // Verificar que el usuario existe
    const existingUser = await prisma.user.findUnique({
      where: { id: authReq.user.id }
    });

    if (!existingUser) {
      return res.status(404).json({ 
        success: false,
        error: "Usuario no encontrado" 
      });
    }

    // Para ADMIN: verificar que no sea el último admin
    if (existingUser.role === 'ADMIN') {
      const adminCount = await prisma.user.count({
        where: { role: 'ADMIN' }
      });
      
      if (adminCount <= 1) {
        return res.status(400).json({
          success: false,
          error: "No se puede eliminar el único administrador del sistema"
        });
      }
    }

    // Eliminar en transacción para mantener integridad
    await prisma.$transaction(async (tx) => {
      // Para usuarios con muchos recursos, podrías implementar eliminación en cascada
      // Por ahora, eliminamos el usuario y Prisma manejará las relaciones configuradas
      
      await tx.user.delete({
        where: { id: authReq.user.id }
      });
    });

    res.json({
      success: true,
      message: "Cuenta eliminada correctamente"
    });
  } catch (error) {
    console.error("❌ Error al eliminar cuenta:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          error: "Usuario no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al eliminar cuenta" 
    });
  }
};

// ==================== FUNCIONALIDADES ADICIONALES (Futuro) ====================

/**
 * 🔍 Buscar usuarios (solo ADMIN)
 */
export const searchUsers = async (req: Request, res: Response) => {
  try {
    // ✅ FUTURO: Solo ADMIN puede buscar usuarios
    const adminReq = req as AdminRequest;
    const { query, page = 1, limit = 10 } = req.query;

    const pageNum = Math.max(1, parseInt(page as string));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit as string)));
    const skip = (pageNum - 1) * limitNum;

    const whereCondition: any = {};
    
    if (query) {
      whereCondition.OR = [
        { name: { contains: query as string, mode: 'insensitive' } },
        { email: { contains: query as string, mode: 'insensitive' } }
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where: whereCondition,
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isEmailVerified: true,
          provider: true,
          createdAt: true,
          _count: {
            select: {
              tournaments: true,
              teams: true
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum
      }),
      prisma.user.count({ where: whereCondition })
    ]);

    res.json({
      success: true,
      data: users,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    });
  } catch (error) {
    console.error("❌ Error al buscar usuarios:", error);
    res.status(500).json({ 
      success: false,
      error: "Error al buscar usuarios" 
    });
  }
};

/**
 * 👑 Cambiar rol de usuario (solo ADMIN)
 */
export const changeUserRole = async (req: Request, res: Response) => {
  try {
    // ✅ FUTURO: Solo ADMIN puede cambiar roles
    const adminReq = req as AdminRequest;
    const { userId } = req.params;
    const { role } = req.body;

    if (!['ADMIN', 'USER'].includes(role)) {
      return res.status(400).json({
        success: false,
        error: "Rol inválido. Debe ser ADMIN o USER"
      });
    }

    // Verificar que no sea el mismo usuario
    if (parseInt(userId) === adminReq.user.id) {
      return res.status(400).json({
        success: false,
        error: "No puedes cambiar tu propio rol"
      });
    }

    const user = await prisma.user.update({
      where: { id: parseInt(userId) },
      data: { role },
      select: {
        id: true,
        email: true,
        name: true,
        role: true
      }
    });

    res.json({
      success: true,
      message: `Rol de usuario actualizado a ${role}`,
      data: user
    });
  } catch (error) {
    console.error("❌ Error al cambiar rol de usuario:", error);
    
    if (typeof error === "object" && error !== null && "code" in error) {
      const prismaError = error as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          error: "Usuario no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      error: "Error al cambiar rol de usuario" 
    });
  }
};