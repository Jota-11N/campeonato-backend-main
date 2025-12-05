// types/express.d.ts
import { Request } from 'express';
import { Role } from '@prisma/client';

declare global {
  namespace Express {
    interface User {
      id: number;
      email: string;
      name: string;
      role: Role;
      isEmailVerified: boolean;
      provider?: string;
      profilePicture?: string;
    }
    
    interface Request {
      userId?: number;
      user?: User;
      isAdminRequest?: boolean;
      isPublicRequest?: boolean;
    }
  }
}

// Para requests con usuario autenticado
export interface AuthRequest extends Request {
  userId: number;
  user: Express.User;
}

// Para requests de administradores
export interface AdminRequest extends AuthRequest {
  user: Express.User & { role: 'ADMIN' };
  isAdminRequest: true;
}

// Para requests de usuarios normales
export interface UserRequest extends AuthRequest {
  user: Express.User & { role: 'USER' };
  isAdminRequest: false;
}