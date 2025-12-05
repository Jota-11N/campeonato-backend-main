// utils/permissions.ts
import { Request } from 'express';

export interface UserScope {
  userId: number;
  email: string;
  role: string;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  canManageAll: boolean;
  canManageOwn: boolean;
}

// Verificar permisos para gestionar recurso
export const canManageResource = (req: Request, resourceUserId: number): boolean => {
  const userScope = (req as any).userScope as UserScope;
  
  if (!userScope.isAuthenticated) {
    return false;
  }
  
  // SUPER_ADMIN puede hacer todo
  if (userScope.canManageAll) {
    return true;
  }
  
  // ADMIN/USER normal solo puede si es dueño
  return resourceUserId === userScope.userId;
};

// Verificar permisos para ver recurso
export const canViewResource = (req: Request, resource: any): boolean => {
  const userScope = (req as any).userScope as UserScope;
  
  // Si el recurso es público, cualquiera puede verlo
  if (resource.isPublic === true) {
    return true;
  }
  
  // Si está autenticado y es dueño, puede verlo
  if (userScope.isAuthenticated && resource.userId === userScope.userId) {
    return true;
  }
  
  // SUPER_ADMIN puede ver todo
  if (userScope.canManageAll) {
    return true;
  }
  
  return false;
};

// Construir condición WHERE basada en permisos
export const buildWhereCondition = (req: Request): any => {
  const userScope = (req as any).userScope as UserScope;
  
  // No autenticado: solo recursos públicos
  if (!userScope.isAuthenticated) {
    return { isPublic: true };
  }
  
  // SUPER_ADMIN: ve todo
  if (userScope.canManageAll) {
    return {};
  }
  
  // ADMIN/USER normal: ve sus recursos + públicos
  return {
    OR: [
      { userId: userScope.userId },
      { isPublic: true }
    ]
  };
};

// Helper para errores de permisos
export const permissionDenied = (resourceType: string = 'recurso') => {
  return {
    success: false,
    error: 'Permisos insuficientes',
    message: `No tienes permisos para gestionar este ${resourceType}. Solo el creador o administrador principal puede hacerlo.`
  };
};