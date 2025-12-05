// controllers/players.controller.ts - ACTUALIZADO PARA SISTEMA DUAL
import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { AuthRequest, AdminRequest, UserRequest } from "../types/express";

// ==================== RUTAS PÚBLICAS ====================

// 🧾 Listar jugadores (público)
export const list = async (req: Request, res: Response) => {
  try {
    // ✅ CAMBIO: Usar AuthRequest para verificar autenticación opcional
    const authReq = req as AuthRequest;
    
    // Jugadores públicos por defecto
    let whereCondition: any = {};
    
    // Si usuario autenticado es ADMIN, ver todos los jugadores
    if (authReq.user && authReq.user.role === 'ADMIN') {
      // ADMIN ve todo - sin filtro
    } 
    // Si usuario autenticado es USER normal, solo ver sus jugadores
    else if (authReq.user && authReq.user.role === 'USER') {
      whereCondition.userId = authReq.user.id;
    }
    // Si no autenticado, solo jugadores públicos (sin userId o con algún criterio)
    else {
      // En tu esquema actual, no hay campo para jugadores públicos/privados
      // Podrías considerar: whereCondition.userId = null (jugadores sin dueño)
      // Por ahora, mostrar todos con el criterio actual
    }

    const players = await prisma.player.findMany({
      where: whereCondition,
      orderBy: { id: "desc" },
      include: {
        teams: {
          include: { 
            team: true 
          },
          take: 1,
        },
      },
    });

    const data = players.map((p) => ({
      id: p.id,
      firstName: p.firstName,
      lastName: p.lastName,
      number: p.number,
      position: p.position,
      createdAt: p.createdAt,
      team: p.teams[0]?.team || null,
      // Agregar información de autor si está disponible
      isOwnedByUser: authReq.user ? p.userId === authReq.user.id : false
    }));

    res.json({
      success: true,
      data: data,
      count: data.length,
      isAuthenticated: !!authReq.user,
      isAdmin: authReq.user?.role === 'ADMIN'
    });
  } catch (err) {
    console.error("Error al listar jugadores:", err);
    res.status(500).json({ 
      success: false,
      message: "Error al listar jugadores" 
    });
  }
};

// 🔍 Obtener jugador específico (público)
export const getPlayer = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    
    // ✅ CAMBIO: Usar AuthRequest
    const authReq = req as AuthRequest;

    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        message: "ID de jugador inválido" 
      });
    }

    const whereCondition: any = { id };
    
    // Filtros de permisos
    if (authReq.user && authReq.user.role !== 'ADMIN') {
      // USER solo ve sus jugadores
      whereCondition.userId = authReq.user.id;
    }

    const player = await prisma.player.findFirst({
      where: whereCondition,
      include: {
        teams: {
          include: {
            team: true
          },
          orderBy: {
            from: 'desc'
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

    if (!player) {
      return res.status(404).json({ 
        success: false,
        message: "Jugador no encontrado" 
      });
    }

    res.json({
      success: true,
      data: player,
      canEdit: authReq.user ? (authReq.user.role === 'ADMIN' || player.userId === authReq.user.id) : false
    });
  } catch (err) {
    console.error("Error al obtener jugador:", err);
    res.status(500).json({ 
      success: false,
      message: "Error al obtener jugador" 
    });
  }
};

// ==================== RUTAS DE ADMINISTRACIÓN ====================

// 🧍 Crear jugador (solo ADMIN)
export const create = async (req: Request, res: Response) => {
  try {
    const { firstName, lastName, number, position, teamId } = req.body;
    
    // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
    const adminReq = req as AdminRequest;

    if (!firstName || !lastName) {
      return res.status(400).json({ 
        success: false,
        message: "Nombre y apellido son requeridos" 
      });
    }

    // Validaciones adicionales
    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: "Nombre y apellido deben tener al menos 2 caracteres"
      });
    }

    // Preparar datos del jugador
    const playerData: any = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      number: number ? parseInt(number) : null,
      position: position?.trim(),
      userId: adminReq.user.id // Siempre asignar al ADMIN que crea
    };

    const player = await prisma.player.create({
      data: playerData,
    });

    // Asociar con equipo si se proporcionó teamId
    if (teamId && !isNaN(Number(teamId))) {
      try {
        // Verificar que el equipo existe
        const teamExists = await prisma.team.findUnique({
          where: { id: Number(teamId) }
        });

        if (teamExists) {
          await prisma.playerTeam.create({
            data: {
              playerId: player.id,
              teamId: Number(teamId),
            },
          });
        } else {
          console.warn("⚠️ Equipo no encontrado, no se asoció jugador");
        }
      } catch (teamError) {
        console.warn("⚠️ No se pudo asociar el jugador al equipo:", teamError);
        // No falla la creación del jugador
      }
    }

    res.status(201).json({
      success: true,
      message: "Jugador creado exitosamente",
      data: player
    });
  } catch (err) {
    console.error("Error al crear jugador:", err);
    
    if (typeof err === "object" && err !== null && "code" in err) {
      const prismaError = err as any;
      if (prismaError.code === 'P2002') {
        return res.status(400).json({ 
          success: false,
          message: "Ya existe un jugador con esos datos" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      message: "Error al crear jugador" 
    });
  }
};

// ✏️ Actualizar jugador (solo ADMIN o dueño)
export const updatePlayer = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { firstName, lastName, number, position } = req.body;
    
    // ✅ CAMBIO: Usar AdminRequest
    const adminReq = req as AdminRequest;

    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        message: "ID de jugador inválido" 
      });
    }

    // Verificar que el jugador existe
    const existingPlayer = await prisma.player.findFirst({
      where: { id }
    });

    if (!existingPlayer) {
      return res.status(404).json({ 
        success: false,
        message: "Jugador no encontrado" 
      });
    }

    // Verificar permisos: Solo ADMIN puede actualizar cualquier jugador
    // USER solo puede actualizar sus propios jugadores
    const canUpdate = adminReq.user.role === 'ADMIN' || existingPlayer.userId === adminReq.user.id;

    if (!canUpdate) {
      return res.status(403).json({ 
        success: false,
        message: "No tienes permisos para actualizar este jugador" 
      });
    }

    const updateData: any = {};
    if (firstName) updateData.firstName = firstName.trim();
    if (lastName) updateData.lastName = lastName.trim();
    if (number !== undefined) updateData.number = number ? parseInt(number) : null;
    if (position !== undefined) updateData.position = position?.trim();
    
    // Solo ADMIN puede cambiar el userId
    if (adminReq.user.role === 'ADMIN' && req.body.userId) {
      updateData.userId = parseInt(req.body.userId);
    }

    const player = await prisma.player.update({
      where: { id },
      data: updateData,
    });

    res.json({
      success: true,
      message: "Jugador actualizado exitosamente",
      data: player
    });
  } catch (err) {
    console.error("Error al actualizar jugador:", err);
    
    if (typeof err === "object" && err !== null && "code" in err) {
      const prismaError = err as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          message: "Jugador no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      message: "Error al actualizar jugador" 
    });
  }
};

// ➕ Agregar jugador a equipo (solo ADMIN o dueño)
export const addToTeam = async (req: Request, res: Response) => {
  try {
    const playerId = Number(req.params.id);
    const { teamId } = req.body;
    
    // ✅ CAMBIO: Usar AdminRequest
    const adminReq = req as AdminRequest;

    if (isNaN(playerId) || isNaN(Number(teamId))) {
      return res.status(400).json({ 
        success: false,
        message: "IDs inválidos" 
      });
    }

    // Verificar que el jugador existe
    const player = await prisma.player.findFirst({
      where: { id: playerId }
    });

    if (!player) {
      return res.status(404).json({ 
        success: false,
        message: "Jugador no encontrado" 
      });
    }

    // Verificar permisos
    const canManage = adminReq.user.role === 'ADMIN' || player.userId === adminReq.user.id;

    if (!canManage) {
      return res.status(403).json({ 
        success: false,
        message: "No tienes permisos para gestionar este jugador" 
      });
    }

    // Verificar que el equipo existe
    const teamExists = await prisma.team.findUnique({
      where: { id: Number(teamId) }
    });

    if (!teamExists) {
      return res.status(404).json({ 
        success: false,
        message: "Equipo no encontrado" 
      });
    }

    const playerTeam = await prisma.playerTeam.create({
      data: {
        playerId,
        teamId: Number(teamId),
      },
      include: {
        team: true,
        player: true
      }
    });

    res.status(201).json({
      success: true,
      message: "Jugador agregado al equipo exitosamente",
      data: playerTeam
    });
  } catch (err) {
    console.error("Error al agregar jugador al equipo:", err);
    
    if (typeof err === "object" && err !== null && "code" in err) {
      const prismaError = err as any;
      if (prismaError.code === 'P2002') {
        return res.status(400).json({ 
          success: false,
          message: "El jugador ya está en este equipo" 
        });
      }
      if (prismaError.code === 'P2003') {
        return res.status(400).json({ 
          success: false,
          message: "Equipo o jugador no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      message: "Error al agregar jugador al equipo" 
    });
  }
};

// 🗑️ Eliminar jugador (solo ADMIN o dueño)
export const deletePlayer = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    
    // ✅ CAMBIO: Usar AdminRequest
    const adminReq = req as AdminRequest;

    if (isNaN(id)) {
      return res.status(400).json({ 
        success: false,
        message: "ID de jugador inválido" 
      });
    }

    // Verificar que el jugador existe
    const existingPlayer = await prisma.player.findFirst({
      where: { id }
    });

    if (!existingPlayer) {
      return res.status(404).json({ 
        success: false,
        message: "Jugador no encontrado" 
      });
    }

    // Verificar permisos
    const canDelete = adminReq.user.role === 'ADMIN' || existingPlayer.userId === adminReq.user.id;

    if (!canDelete) {
      return res.status(403).json({ 
        success: false,
        message: "No tienes permisos para eliminar este jugador" 
      });
    }

    // Eliminar en transacción para borrar relaciones primero
    await prisma.$transaction(async (tx) => {
      // Eliminar relaciones playerTeam
      await tx.playerTeam.deleteMany({
        where: { playerId: id }
      });

      // Eliminar jugador
      await tx.player.delete({
        where: { id }
      });
    });

    res.json({
      success: true,
      message: "Jugador eliminado exitosamente"
    });
  } catch (err) {
    console.error("Error al eliminar jugador:", err);
    
    if (typeof err === "object" && err !== null && "code" in err) {
      const prismaError = err as any;
      if (prismaError.code === 'P2025') {
        return res.status(404).json({ 
          success: false,
          message: "Jugador no encontrado" 
        });
      }
    }
    
    res.status(500).json({ 
      success: false,
      message: "Error al eliminar jugador" 
    });
  }
};