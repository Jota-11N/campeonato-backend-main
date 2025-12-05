// controllers/news.controller.ts - ACTUALIZADO PARA SISTEMA DUAL
import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest, AdminRequest, UserRequest } from '../types/express';

const prisma = new PrismaClient();

// ==================== FUNCIONES PARA EL CONTROLADOR ====================

// Para Back Office - Obtener TODAS las noticias
const getAllNews = async (req: Request, res: Response) => {
  try {
    const { page = '1', limit = '50', search = '', tournamentId = '' } = req.query;
    
    const where: any = {};
    
    // Filtrar por búsqueda
    if (search) {
      where.OR = [
        { title: { contains: search as string, mode: 'insensitive' } },
        { content: { contains: search as string, mode: 'insensitive' } }
      ];
    }
    
    // Filtrar por torneo
    if (tournamentId) {
      where.tournamentId = parseInt(tournamentId as string);
    }
    
    const news = await prisma.news.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            profilePicture: true
          }
        },
        tournament: {
          select: {
            id: true,
            name: true,
            sportType: true,
            status: true
          }
        },
        _count: {
          select: {
            likes: true,
            comments: true
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      skip: (parseInt(page as string) - 1) * parseInt(limit as string),
      take: parseInt(limit as string)
    });

    const total = await prisma.news.count({ where });

    res.json({
      news,
      pagination: {
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        total,
        pages: Math.ceil(total / parseInt(limit as string))
      }
    });
  } catch (error: any) {
    console.error('❌ Error fetching all news:', error);
    res.status(500).json({ 
      message: 'Error al obtener todas las noticias',
      error: error.message 
    });
  }
};

// Para Back Office - Crear noticia en cualquier torneo
const createNewsInAnyTournament = async (req: Request, res: Response) => {
  try {
    const { title, content, image, isPublic = true, tournamentId } = req.body;
    
    // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
    const adminReq = req as AdminRequest;
    
    console.log("🔍 POST /api/news - Back Office");
    console.log("📋 Datos recibidos:", { title, content, image, isPublic, tournamentId });
    console.log("👤 Usuario que intenta crear:", adminReq.user);

    // Verificar que el torneo existe
    const tournament = await prisma.tournament.findUnique({
      where: { id: parseInt(tournamentId) }
    });

    if (!tournament) {
      console.log("❌ Torneo no encontrado");
      return res.status(404).json({ message: 'Torneo no encontrado' });
    }

    // Solo admin puede crear noticias desde Back Office
    if (adminReq.user.role !== 'ADMIN') {
      console.log("❌ Usuario no es admin");
      return res.status(403).json({ 
        message: 'Solo administradores pueden usar esta función' 
      });
    }

    // Validaciones de datos
    if (!title?.trim()) {
      return res.status(400).json({ message: 'El título es requerido' });
    }

    if (!content?.trim()) {
      return res.status(400).json({ message: 'El contenido es requerido' });
    }

    console.log("✅ Permisos verificados, creando noticia...");

    const news = await prisma.news.create({
      data: {
        title: title.trim(),
        content: content.trim(),
        image: image?.trim() || null,
        isPublic: Boolean(isPublic),
        userId: adminReq.user.id,
        tournamentId: parseInt(tournamentId)
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            profilePicture: true
          }
        },
        tournament: {
          select: {
            id: true,
            name: true,
            sportType: true,
            status: true
          }
        }
      }
    });

    console.log("✅ Noticia creada exitosamente desde Back Office - ID:", news.id);
    res.status(201).json(news);
  } catch (error: any) {
    console.error('❌ Error creating news from admin:', error);
    res.status(500).json({ 
      message: 'Error al crear la noticia',
      error: error.message 
    });
  }
};

// Para Back Office - Estadísticas
const getNewsStats = async (req: Request, res: Response) => {
  try {
    const total = await prisma.news.count();
    const published = await prisma.news.count({ where: { isPublic: true } });
    const drafts = await prisma.news.count({ where: { isPublic: false } });
    
    // Últimos 7 días
    const lastWeek = new Date();
    lastWeek.setDate(lastWeek.getDate() - 7);
    
    const lastWeekCount = await prisma.news.count({
      where: {
        createdAt: { gte: lastWeek }
      }
    });

    // Por torneo
    const byTournament = await prisma.news.groupBy({
      by: ['tournamentId'],
      _count: {
        id: true
      },
      orderBy: {
        _count: {
          id: 'desc'
        }
      }
    });

    // Enriquecer con nombres de torneos
    const tournamentsWithNames = await Promise.all(
      byTournament.map(async (item) => {
        const tournament = await prisma.tournament.findUnique({
          where: { id: item.tournamentId },
          select: { name: true, sportType: true }
        });
        return {
          tournamentId: item.tournamentId,
          tournamentName: tournament?.name || 'Desconocido',
          sportType: tournament?.sportType,
          count: item._count.id
        };
      })
    );

    res.json({
      total,
      published,
      drafts,
      lastWeek: lastWeekCount,
      byTournament: tournamentsWithNames
    });
  } catch (error: any) {
    console.error('❌ Error getting news stats:', error);
    res.status(500).json({ 
      message: 'Error al obtener estadísticas',
      error: error.message 
    });
  }
};

// ==================== CONTROLADOR PRINCIPAL ====================

export const newsController = {
  // ==================== RUTAS PÚBLICAS ====================

  // Obtener todas las noticias de un torneo
  getTournamentNews: async (req: Request, res: Response) => {
    try {
      console.log("🔍 GET /api/tournaments/:id/news - Solicitado");
      const { tournamentId } = req.params;
      
      // ✅ CAMBIO: Usar AuthRequest
      const authReq = req as AuthRequest;
      const userId = authReq.user?.id;
      
      console.log("📋 Tournament ID:", tournamentId);
      console.log("👤 User ID:", userId);

      // Lógica de permisos
      let whereClause: any = {
        tournamentId: parseInt(tournamentId)
      };

      // Si hay usuario autenticado
      if (authReq.user) {
        const tournament = await prisma.tournament.findUnique({
          where: { id: parseInt(tournamentId) },
          select: { userId: true }
        });

        // ADMIN o creador del torneo puede ver borradores
        const canSeeDrafts = authReq.user.role === 'ADMIN' || tournament?.userId === userId;
        
        if (!canSeeDrafts) {
          whereClause.isPublic = true;
        }
      } else {
        // Usuario no autenticado - solo públicas
        whereClause.isPublic = true;
      }

      const news = await prisma.news.findMany({
        where: whereClause,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true
            }
          },
          _count: {
            select: {
              likes: true,
              comments: true
            }
          }
        },
        orderBy: {
          createdAt: 'desc'
        }
      });

      console.log("✅ Noticias encontradas:", news.length);
      res.json(news);
    } catch (error: any) {
      console.error('❌ Error fetching tournament news:', error);
      res.status(500).json({ 
        message: 'Error al cargar las noticias',
        error: error.message 
      });
    }
  },

  // Obtener noticia específica
  getNewsById: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      
      // ✅ CAMBIO: Usar AuthRequest
      const authReq = req as AuthRequest;
      const userId = authReq.user?.id;
      
      console.log("🔍 GET /api/news/:id - Solicitado - ID:", id);
      console.log("👤 User ID:", userId);

      const news = await prisma.news.findUnique({
        where: { id: parseInt(id) },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true
            }
          },
          tournament: {
            select: {
              id: true,
              name: true,
              userId: true
            }
          },
          _count: {
            select: {
              likes: true,
              comments: true
            }
          }
        }
      });

      if (!news) {
        console.log("❌ Noticia no encontrada");
        return res.status(404).json({ message: 'Noticia no encontrada' });
      }

      // Verificar permisos para noticias privadas
      if (!news.isPublic) {
        // Solo ADMIN, creador del torneo o autor de la noticia pueden ver privadas
        const canSeePrivate = authReq.user?.role === 'ADMIN' || 
                            news.tournament.userId === userId || 
                            news.userId === userId;
        
        if (!canSeePrivate) {
          console.log("❌ Usuario no puede ver noticia privada");
          return res.status(403).json({ 
            message: 'No tienes permisos para ver esta noticia' 
          });
        }
      }

      console.log("✅ Noticia encontrada:", news.title);
      res.json(news);
    } catch (error: any) {
      console.error('❌ Error fetching news:', error);
      res.status(500).json({ 
        message: 'Error al cargar la noticia',
        error: error.message 
      });
    }
  },

  // ==================== RUTAS PARA BACK OFFICE ====================
  // Back Office - Crear noticia desde panel de control
  createNewsFromAdmin: createNewsInAnyTournament,

  // Back Office - Estadísticas
  getNewsStats: getNewsStats,

  // ==================== RUTAS DE ADMINISTRACIÓN ====================

  // Crear nueva noticia en un torneo específico
  createNews: async (req: Request, res: Response) => {
    try {
      console.log("🔍 POST /api/tournaments/:id/news - Solicitado");
      const { tournamentId } = req.params;
      const { title, content, image, isPublic = true } = req.body;
      
      // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
      const adminReq = req as AdminRequest;
      
      console.log("📋 Datos recibidos:", { tournamentId, title, content, image, isPublic });
      console.log("👤 Usuario que intenta crear:", adminReq.user);

      // Verificar que el torneo existe
      const tournament = await prisma.tournament.findUnique({
        where: { id: parseInt(tournamentId) }
      });

      if (!tournament) {
        console.log("❌ Torneo no encontrado");
        return res.status(404).json({ message: 'Torneo no encontrado' });
      }

      // ✅ MEJORADO: Solo ADMIN o creador del torneo puede crear noticias
      const canCreate = adminReq.user.role === 'ADMIN' || tournament.userId === adminReq.user.id;

      if (!canCreate) {
        console.log("❌ Usuario no tiene permisos");
        return res.status(403).json({ 
          message: 'No tienes permisos para crear noticias en este torneo' 
        });
      }

      // Validaciones de datos
      if (!title?.trim()) {
        return res.status(400).json({ message: 'El título es requerido' });
      }

      if (!content?.trim()) {
        return res.status(400).json({ message: 'El contenido es requerido' });
      }

      console.log("✅ Permisos verificados, creando noticia...");

      const news = await prisma.news.create({
        data: {
          title: title.trim(),
          content: content.trim(),
          image: image?.trim() || null,
          isPublic: Boolean(isPublic),
          tournamentId: parseInt(tournamentId),
          userId: adminReq.user.id
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true
            }
          },
          _count: {
            select: {
              likes: true,
              comments: true
            }
          }
        }
      });

      console.log("✅ Noticia creada exitosamente - ID:", news.id);
      res.status(201).json(news);

    } catch (error: any) {
      console.error('❌ Error creating news:', error);
      res.status(500).json({ 
        message: 'Error al crear la noticia',
        error: error.message 
      });
    }
  },

  // Actualizar noticia
  updateNews: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { title, content, image, isPublic } = req.body;
      
      // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
      const adminReq = req as AdminRequest;

      console.log("🔍 PATCH /api/news/:id - Solicitado - ID:", id);
      console.log("📋 Datos a actualizar:", { title, content, image, isPublic });
      console.log("👤 Usuario que intenta actualizar:", adminReq.user);

      // Verificar que la noticia existe
      const existingNews = await prisma.news.findUnique({
        where: { id: parseInt(id) },
        include: {
          tournament: {
            select: {
              userId: true
            }
          },
          user: true
        }
      });

      if (!existingNews) {
        console.log("❌ Noticia no encontrada");
        return res.status(404).json({ message: 'Noticia no encontrada' });
      }

      // ✅ MEJORADO: Solo ADMIN, creador del torneo o autor puede actualizar
      const canUpdate = adminReq.user.role === 'ADMIN' || 
                       existingNews.tournament.userId === adminReq.user.id || 
                       existingNews.userId === adminReq.user.id;

      if (!canUpdate) {
        console.log("❌ Usuario no tiene permisos para editar");
        return res.status(403).json({ 
          message: 'No tienes permisos para editar esta noticia' 
        });
      }

      // Preparar datos de actualización
      const updateData: any = {};
      if (title !== undefined) updateData.title = title.trim();
      if (content !== undefined) updateData.content = content.trim();
      if (image !== undefined) updateData.image = image?.trim() || null;
      if (isPublic !== undefined) updateData.isPublic = Boolean(isPublic);

      const updatedNews = await prisma.news.update({
        where: { id: parseInt(id) },
        data: updateData,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true
            }
          },
          _count: {
            select: {
              likes: true,
              comments: true
            }
          }
        }
      });

      console.log("✅ Noticia actualizada - ID:", updatedNews.id);
      res.json(updatedNews);
    } catch (error: any) {
      console.error('❌ Error updating news:', error);
      res.status(500).json({ 
        message: 'Error al actualizar la noticia',
        error: error.message 
      });
    }
  },

  // Eliminar noticia
  deleteNews: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      
      // ✅ CAMBIO: Usar AdminRequest para verificar que es ADMIN
      const adminReq = req as AdminRequest;

      console.log("🔍 DELETE /api/news/:id - Solicitado - ID:", id);
      console.log("👤 Usuario que intenta eliminar:", adminReq.user);

      // Verificar que la noticia existe
      const existingNews = await prisma.news.findUnique({
        where: { id: parseInt(id) },
        include: {
          tournament: {
            select: {
              userId: true
            }
          },
          user: true
        }
      });

      if (!existingNews) {
        console.log("❌ Noticia no encontrada");
        return res.status(404).json({ message: 'Noticia no encontrada' });
      }

      // ✅ MEJORADO: Solo ADMIN, creador del torneo o autor puede eliminar
      const canDelete = adminReq.user.role === 'ADMIN' || 
                       existingNews.tournament.userId === adminReq.user.id || 
                       existingNews.userId === adminReq.user.id;

      if (!canDelete) {
        console.log("❌ Usuario no tiene permisos para eliminar");
        return res.status(403).json({ 
          message: 'No tienes permisos para eliminar esta noticia' 
        });
      }

      // Eliminar en transacción
      await prisma.$transaction(async (tx) => {
        await tx.like.deleteMany({
          where: { newsId: parseInt(id) }
        });

        await tx.comment.deleteMany({
          where: { newsId: parseInt(id) }
        });

        await tx.news.delete({
          where: { id: parseInt(id) }
        });
      });

      console.log("✅ Noticia eliminada - ID:", id);
      res.json({ 
        success: true,
        message: 'Noticia eliminada correctamente' 
      });
    } catch (error: any) {
      console.error('❌ Error deleting news:', error);
      res.status(500).json({ 
        message: 'Error al eliminar la noticia',
        error: error.message 
      });
    }
  },

  // ==================== FUNCIONALIDADES FUTURAS (Front Office) ====================

  // LIKE NEWS (Para usuarios normales - FUTURO)
  likeNews: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      
      // ✅ FUTURO: Usar UserRequest para usuarios normales
      const userReq = req as UserRequest;
      
      console.log("❤️ Usuario quiere dar like a noticia:", id);
      console.log("👤 Usuario:", userReq.user.id);

      // Verificar que la noticia existe y es pública
      const news = await prisma.news.findUnique({
        where: { id: parseInt(id) },
        select: { isPublic: true }
      });

      if (!news || !news.isPublic) {
        return res.status(404).json({ message: 'Noticia no encontrada o no disponible' });
      }

      // Verificar si ya dio like
      const existingLike = await prisma.like.findFirst({
        where: {
          userId: userReq.user.id,
          newsId: parseInt(id)
        }
      });

      if (existingLike) {
        // Quitar like
        await prisma.like.delete({
          where: { id: existingLike.id }
        });
        return res.json({ liked: false, message: 'Like removido' });
      } else {
        // Dar like
        await prisma.like.create({
          data: {
            userId: userReq.user.id,
            newsId: parseInt(id)
          }
        });
        return res.json({ liked: true, message: 'Like agregado' });
      }
    } catch (error: any) {
      console.error('❌ Error liking news:', error);
      res.status(500).json({ 
        message: 'Error al procesar el like',
        error: error.message 
      });
    }
  },

  // ADD COMMENT (Para usuarios normales - FUTURO)
    // ADD COMMENT (Para usuarios normales - FUTURO)
  addComment: async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const { content } = req.body;
      
      // ✅ FUTURO: Usar UserRequest para usuarios normales
      const userReq = req as UserRequest;

      if (!content?.trim()) {
        return res.status(400).json({ message: 'El contenido del comentario es requerido' });
      }

      // Verificar que la noticia existe y es pública
      const news = await prisma.news.findUnique({
        where: { id: parseInt(id) },
        select: { isPublic: true }
      });

      if (!news || !news.isPublic) {
        return res.status(404).json({ message: 'Noticia no encontrada o no disponible' });
      }

      const comment = await prisma.comment.create({
        data: {
          content: content.trim(),
          userId: userReq.user.id,
          newsId: parseInt(id)
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              profilePicture: true
            }
          }
        }
      });

      res.status(201).json(comment);
    } catch (error: any) {
      console.error('❌ Error adding comment:', error);
      res.status(500).json({ 
        message: 'Error al agregar comentario',
        error: error.message 
      });
    }
  },

  // Para Back Office - Obtener TODAS las noticias
  getAllNews: getAllNews,
  
};