// middleware/scope.ts
import { Request, Response, NextFunction } from 'express';

// Definir los SUPER_ADMINS (tus emails principales)
const SUPER_ADMINS = ['jot11nh@gmail.com']; // CAMBIA ESTOS EMAILS

export const userScope = (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = (req as any).user;
    
    if (!user) {
      (req as any).userScope = {
        userId: null,
        isAuthenticated: false,
        isSuperAdmin: false,
        canManageAll: false
      };
      return next();
    }

    // Verificar si es SUPER_ADMIN
    const isSuperAdmin = SUPER_ADMINS.includes(user.email.toLowerCase());
    
    // Configurar scope del usuario
    (req as any).userScope = {
      userId: user.id,
      email: user.email,
      role: user.role,
      isAuthenticated: true,
      isSuperAdmin: isSuperAdmin,
      canManageAll: isSuperAdmin, // Solo SUPER_ADMIN puede gestionar todo
      canManageOwn: user.role === 'ADMIN' || user.role === 'USER' // Admin y User pueden gestionar solo lo suyo
    };

    console.log(`🔐 Scope configurado para: ${user.email} | SuperAdmin: ${isSuperAdmin} | Role: ${user.role}`);
    
    next();
  } catch (error) {
    console.error('❌ Error en userScope middleware:', error);
    next();
  }
};