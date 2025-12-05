// middleware/auth.ts
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// ==================== MIDDLEWARE BASE ====================

/**
 * Middleware que carga usuario si existe token
 * @param required Si es true, requiere token válido
 * @param allowedRoles Roles permitidos (si no se especifica, todos)
 */
export const auth = (required: boolean = true, allowedRoles?: Role[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

      // Caso: No requiere autenticación
      if (!required && !token) {
        return next();
      }

      // Caso: Requiere token pero no hay
      if (required && !token) {
        return res.status(401).json({ 
          success: false,
          message: 'No autorizado - Token requerido' 
        });
      }

      // Caso: Hay token, verificar
      if (token) {
        const decoded = jwt.verify(token, JWT_SECRET) as {
          id: number;
          email: string;
          role: Role;
          isEmailVerified: boolean;
        };

        // Buscar usuario en DB
        const userFromDb = await prisma.user.findUnique({
          where: { id: decoded.id },
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            isEmailVerified: true,
            provider: true,
            profilePicture: true,
          }
        });

        if (!userFromDb) {
          if (required) {
            return res.status(401).json({ 
              success: false,
              message: 'Usuario no encontrado' 
            });
          }
          return next();
        }

        // Verificar roles permitidos
        if (allowedRoles && !allowedRoles.includes(userFromDb.role)) {
          return res.status(403).json({ 
            success: false,
            message: `Acceso denegado - Rol no permitido. Requerido: ${allowedRoles.join(' o ')}` 
          });
        }

        // Extender el objeto Request con la información del usuario
        // Esto es seguro porque estamos modificando el objeto original
        const reqWithUser = req as Request & {
          userId: number;
          user: Express.User;
        };

        reqWithUser.userId = userFromDb.id;
        reqWithUser.user = {
          id: userFromDb.id,
          email: userFromDb.email,
          name: userFromDb.name,
          role: userFromDb.role,
          isEmailVerified: userFromDb.isEmailVerified,
          provider: userFromDb.provider || undefined,
          profilePicture: userFromDb.profilePicture || undefined
        };

        // Marcar tipo de request
        reqWithUser.isAdminRequest = userFromDb.role === 'ADMIN';
        reqWithUser.isPublicRequest = userFromDb.role === 'USER';
      }

      next();
      
    } catch (error: any) {
      // Si no es requerido, continuar
      if (!required) {
        return next();
      }
      
      // Manejo específico de errores JWT
      if (error.name === 'JsonWebTokenError') {
        return res.status(401).json({ 
          success: false,
          message: 'Token inválido'
        });
      }
      
      if (error.name === 'TokenExpiredError') {
        return res.status(401).json({ 
          success: false,
          message: 'Token expirado'
        });
      }
      
      console.error('Error en middleware auth:', error);
      return res.status(500).json({ 
        success: false,
        message: 'Error interno del servidor'
      });
    }
  };
};

// ==================== MIDDLEWARES ESPECÍFICOS ====================

/**
 * Requiere que el usuario esté autenticado
 */
export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const reqWithUser = req as Request & { user?: Express.User };
  
  if (!reqWithUser.user) {
    return res.status(401).json({ 
      success: false,
      message: 'Se requiere autenticación' 
    });
  }
  next();
};

/**
 * Requiere que el usuario sea ADMIN
 */
export const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
  const reqWithUser = req as Request & { user?: Express.User };
  
  if (!reqWithUser.user) {
    return res.status(401).json({ 
      success: false,
      message: 'Se requiere autenticación' 
    });
  }
  
  if (reqWithUser.user.role !== 'ADMIN') {
    return res.status(403).json({ 
      success: false,
      message: 'Acceso denegado - Se requiere rol de ADMIN' 
    });
  }
  
  next();
};

/**
 * Requiere que el usuario sea USER normal
 */
export const requireUser = (req: Request, res: Response, next: NextFunction) => {
  const reqWithUser = req as Request & { user?: Express.User };
  
  if (!reqWithUser.user) {
    return res.status(401).json({ 
      success: false,
      message: 'Se requiere autenticación' 
    });
  }
  
  if (reqWithUser.user.role !== 'USER') {
    return res.status(403).json({ 
      success: false,
      message: 'Acceso denegado - Esta funcionalidad es solo para usuarios regulares' 
    });
  }
  
  next();
};

/**
 * Permite ambos roles (ADMIN y USER)
 */
export const requireAnyAuth = (req: Request, res: Response, next: NextFunction) => {
  const reqWithUser = req as Request & { user?: Express.User };
  
  if (!reqWithUser.user) {
    return res.status(401).json({ 
      success: false,
      message: 'Se requiere autenticación' 
    });
  }
  
  if (!['ADMIN', 'USER'].includes(reqWithUser.user.role)) {
    return res.status(403).json({ 
      success: false,
      message: 'Rol no permitido' 
    });
  }
  
  next();
};

/**
 * Requiere email verificado
 */
export const requireVerifiedEmail = (req: Request, res: Response, next: NextFunction) => {
  const reqWithUser = req as Request & { user?: Express.User };
  
  if (!reqWithUser.user) {
    return res.status(401).json({ 
      success: false,
      message: 'Se requiere autenticación' 
    });
  }
  
  if (!reqWithUser.user.isEmailVerified) {
    return res.status(403).json({ 
      success: false,
      message: 'Se requiere verificación de email para esta acción' 
    });
  }
  
  next();
};

/**
 * Middleware para endpoints públicos (sin autenticación)
 */
export const publicOnly = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  
  if (authHeader?.startsWith('Bearer ')) {
    return res.status(403).json({ 
      success: false,
      message: 'Este endpoint es solo para usuarios no autenticados' 
    });
  }
  
  next();
};

// ==================== UTILIDADES PARA RUTAS ====================

/**
 * Helper para crear rutas de Admin (Back Office)
 */
export const adminRoutes = () => {
  return [auth(true, ['ADMIN']), requireAdmin];
};

/**
 * Helper para crear rutas de Usuario (Front Office)
 */
export const userRoutes = () => {
  return [auth(true, ['USER']), requireUser];
};

/**
 * Helper para crear rutas compartidas
 */
export const sharedRoutes = () => {
  return [auth(true, ['ADMIN', 'USER']), requireAnyAuth];
};

/**
 * Helper para rutas públicas (con autenticación opcional)
 */
export const publicRoutes = () => {
  return [auth(false)];
};

// ==================== MIDDLEWARE ESPECIALIZADO PARA FACEBOOK ====================

/**
 * Middleware para rutas que requieren token temporal de Facebook
 */
export const facebookTempAuth = () => {
  return [
    // Verificar token
    (req: Request, res: Response, next: NextFunction) => {
      const authHeader = req.headers.authorization;
      
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ 
          success: false, 
          message: 'Token no proporcionado' 
        });
      }

      const token = authHeader.split(' ')[1];

      try {
        const decoded = jwt.verify(token, JWT_SECRET!) as any;
        
        // Verificar que sea un token temporal de Facebook
        if (decoded.type !== 'facebook_temp') {
          return res.status(401).json({
            success: false,
            message: 'Token inválido para esta operación'
          });
        }

        // Añadir usuario a la request
        (req as any).user = {
          id: decoded.id,
          providerId: decoded.providerId,
          role: decoded.role,
          needsEmailUpdate: decoded.needsEmailUpdate
        };

        next();
      } catch (error) {
        return res.status(401).json({
          success: false,
          message: 'Token inválido o expirado'
        });
      }
    }
  ];
};