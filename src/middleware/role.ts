import { Response, NextFunction } from "express";

export const requireRole = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // Acceder a user desde req extendido
    const user = (req as any).user;
    
    if (!user) {
      return res.status(401).json({ 
        success: false,
        message: 'Se requiere autenticación' 
      });
    }
    
    if (!roles.includes(user.role)) {
      return res.status(403).json({ 
        success: false,
        message: `Acceso denegado - Rol requerido: ${roles.join(' o ')}` 
      });
    }
    next();
  };
};