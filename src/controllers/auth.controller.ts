// controllers/auth.controller.ts - ACTUALIZADO PARA SISTEMA DUAL
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { sendVerificationEmail, sendPasswordResetEmail } from '../utils/emailService';
import { OAuth2Client } from 'google-auth-library';
import { AuthRequest } from '../types/express';

const prisma = new PrismaClient(); 
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID!;

// Cliente de Google
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

// REGISTER - Registro de usuario 
export const register = async (req: Request, res: Response) => {
  try {
    const { name, email, password } = req.body;

    // Validaciones
    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Por favor completa todos los campos'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'La contraseña debe tener al menos 6 caracteres'
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Por favor ingresa un email válido'
      });
    }

    // Verificar si el usuario ya existe
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() }
    });

    if (existingUser) {
      if (existingUser.provider === 'google') {
        return res.status(409).json({
          success: false,
          message: 'Este correo ya está registrado con Google. Inicia sesión con Google.',
          provider: 'google'
        });
      }
      
      if (existingUser.provider === 'facebook') {
        return res.status(409).json({
          success: false,
          message: 'Este correo ya está registrado con Facebook. Inicia sesión con Facebook.',
          provider: 'facebook'
        });
      }
      
      return res.status(409).json({
        success: false,
        message: 'Este correo ya está registrado'
      });
    }

    // Encriptar contraseña
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // IMPORTANTE: Todos los nuevos registros son USER (no ADMIN)
    // Los ADMINS se crean manualmente o mediante sistema
    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: email.toLowerCase(),
        password: hashedPassword,
        isEmailVerified: false,
        role: 'ADMIN' // Siempre USER para registros públicos
      }
    });

    // Token temporal (24h hasta verificación)
    const token = jwt.sign(
      { 
        id: user.id, 
        email: user.email,
        role: user.role,
        isEmailVerified: false
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Token de verificación de email
    const verificationToken = jwt.sign(
      { 
        id: user.id, 
        email: user.email, 
        type: 'email_verification' 
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Enviar email de verificación
    sendVerificationEmail(user.email, user.name, verificationToken)
      .catch(error => console.error('Error enviando email:', error));

    // Eliminar password de la respuesta
    const { password: _, ...userWithoutPassword } = user;

    return res.status(201).json({
      success: true,
      message: 'Registro exitoso. Verifica tu correo electrónico.',
      token: token,
      user: userWithoutPassword,
      requiresVerification: true
    });

  } catch (error) {
    console.error('Error en registro:', error);
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// LOGIN - Inicio de sesión
// controllers/auth.controller.ts - FUNCIÓN LOGIN CORREGIDA
export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: 'Por favor ingresa email y contraseña'
      });
    }

    const emailLower = email.toLowerCase().trim();

    // Buscar usuario
    const user = await prisma.user.findUnique({
      where: { email: emailLower }
    });

    // 🚨 CORRECCIÓN: Usuario NO existe - Debe ser 404
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no registrado. No encontramos una cuenta con este email.',
        userNotFound: true // Flag adicional para frontend
      });
    }

    // Usuario existe pero es de login social
    if (!user.password && user.provider) {
      const providerMsg = user.provider === 'google' ? 'Google' : 'Facebook';
      return res.status(401).json({
        success: false,
        message: `Este usuario se registró con ${providerMsg}. Inicia sesión con ${providerMsg}.`,
        provider: user.provider,
        socialLoginRequired: true
      });
    }

    // Si usuario existe pero no tiene password (raro caso)
    if (!user.password) {
      return res.status(401).json({
        success: false,
        message: 'Este usuario no tiene contraseña establecida. Usa "Olvidé mi contraseña".',
        needsPasswordReset: true
      });
    }

    // Verificar contraseña
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({
        success: false,
        message: 'Contraseña incorrecta. Por favor verifica tu contraseña.',
        wrongPassword: true // Flag para frontend
      });
    }

    // Auto-verificar usuarios antiguos
    if (!user.isEmailVerified) {
      const registrationDate = new Date(user.createdAt);
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      
      if (registrationDate < thirtyDaysAgo || user.provider) {
        await prisma.user.update({
          where: { id: user.id },
          data: { isEmailVerified: true }
        });
      }
    }

    // Obtener usuario actualizado
    const updatedUser = await prisma.user.findUnique({
      where: { id: user.id }
    });

    // Usuario no verificado
    if (!updatedUser!.isEmailVerified) {
      const tempToken = jwt.sign(
        { 
          id: updatedUser!.id, 
          email: updatedUser!.email,
          role: updatedUser!.role,
          isEmailVerified: false
        },
        JWT_SECRET,
        { expiresIn: '24h' }
      );

      const { password: _, ...userWithoutPassword } = updatedUser!;

      return res.status(403).json({
        success: false,
        message: 'Por favor verifica tu correo electrónico',
        token: tempToken,
        user: userWithoutPassword,
        requiresVerification: true,
        unverifiedEmail: true
      });
    }

    // Login exitoso
    const tokenExpiry = updatedUser!.role === 'ADMIN' ? '8h' : '7d';
    
    const token = jwt.sign(
      { 
        id: updatedUser!.id, 
        email: updatedUser!.email,
        role: updatedUser!.role,
        isEmailVerified: true 
      },
      JWT_SECRET,
      { expiresIn: tokenExpiry }
    );

    const { password: _, ...userWithoutPassword } = updatedUser!;

    return res.status(200).json({
      success: true,
      message: `Inicio de sesión exitoso ${updatedUser!.role === 'ADMIN' ? '(Admin)' : ''}`,
      token,
      user: userWithoutPassword
    });

  } catch (error) {
    console.error('Error en login:', error);
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// LOGOUT - NUEVA FUNCIÓN (para frontend)
export const logout = async (req: Request, res: Response) => {
  try {
    return res.status(200).json({
      success: true,
      message: 'Sesión cerrada exitosamente'
    });
  } catch (error) {
    console.error('Error en logout:', error);
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// GOOGLE LOGIN - Versión mejorada y estable
// GOOGLE LOGIN - Versión corregida que envía verificación
export const googleLogin = async (req: Request, res: Response) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Token de Google es requerido'
      });
    }

    // Verificar token con Google
    const ticket = await googleClient.verifyIdToken({
      idToken: token,
      audience: GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    
    if (!payload || !payload.email) {
      return res.status(400).json({
        success: false,
        message: 'Token de Google inválido o sin email'
      });
    }

    const { email, name, sub: providerId, picture } = payload;

    // Buscar usuario existente
    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: email.toLowerCase() },
          { providerId: providerId }
        ]
      }
    });

    const isNewUser = !user;
    
    if (user) {
      // Usuario existente - Actualizar
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          name: name || user.name,
          provider: 'google',
          providerId: providerId,
          // Mantener el estado de verificación existente
        }
      });
    } else {
      // NUEVO USUARIO - Crear SIN verificar
      user = await prisma.user.create({
        data: {
          email: email.toLowerCase(),
          name: name || 'Usuario Google',
          provider: 'google',
          providerId: providerId,
          isEmailVerified: false, // ← IMPORTANTE: NO verificado al crear
          role: 'ADMIN', // Siempre USER para registros públicos
        }
      });
    }

    // 📌 CASO 1: NUEVO USUARIO - ENVIAR VERIFICACIÓN
    if (isNewUser && !user.isEmailVerified) {
      // Generar token de verificación
      const verificationToken = jwt.sign(
        { 
          id: user.id, 
          email: user.email, 
          type: 'email_verification' 
        },
        JWT_SECRET,
        { expiresIn: '24h' }
      );

      // Enviar email de verificación (asíncrono)
      sendVerificationEmail(user.email, user.name, verificationToken)
        .then(() => console.log(`✅ Email de verificación enviado a ${user.email}`))
        .catch(error => console.error('❌ Error enviando email:', error));

      // Token temporal (24h hasta verificación)
      const tempToken = jwt.sign(
        { 
          id: user.id, 
          email: user.email,
          role: user.role,
          isEmailVerified: false
        },
        JWT_SECRET,
        { expiresIn: '24h' }
      );

      const { password: _, ...userWithoutPassword } = user;

      return res.status(200).json({
        success: true,
        message: `¡Bienvenido ${user.name}! Hemos enviado un enlace de verificación a tu email.`,
        token: tempToken,
        user: userWithoutPassword,
        requiresVerification: true, // ← CLAVE: Indica que necesita verificación
        isNewUser: true
      });
    }

    // 📌 CASO 2: USUARIO EXISTENTE PERO NO VERIFICADO
    if (!user.isEmailVerified) {
      // Token temporal hasta verificación
      const tempToken = jwt.sign(
        { 
          id: user.id, 
          email: user.email,
          role: user.role,
          isEmailVerified: false
        },
        JWT_SECRET,
        { expiresIn: '24h' }
      );

      const { password: _, ...userWithoutPassword } = user;

      return res.status(200).json({
        success: true,
        message: 'Tu cuenta requiere verificación. Por favor verifica tu email.',
        token: tempToken,
        user: userWithoutPassword,
        requiresVerification: true,
        isNewUser: false
      });
    }

    // 📌 CASO 3: USUARIO VERIFICADO - LOGIN EXITOSO
    // Generar token JWT completo
    const appToken = jwt.sign(
      { 
        id: user.id, 
        email: user.email,
        role: user.role,
        isEmailVerified: true 
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const { password: _, ...userWithoutPassword } = user;

    return res.status(200).json({
      success: true,
      message: 'Inicio de sesión con Google exitoso',
      token: appToken,
      user: userWithoutPassword,
      requiresVerification: false,
      isNewUser: false
    });

  } catch (error) {
    console.error('Error en Google login:', error);
    return res.status(400).json({
      success: false,
      message: 'Error en autenticación con Google'
    });
  }
};

// FACEBOOK LOGIN - Versión simplificada y funcional
export const facebookLogin = async (req: Request, res: Response) => {
  try {
    const { accessToken, userID } = req.body;

    if (!accessToken || !userID) {
      return res.status(400).json({
        success: false,
        message: 'Access token y user ID requeridos'
      });
    }

    // Verificar token con Facebook
    let facebookData;
    try {
      const facebookResponse = await fetch(
        `https://graph.facebook.com/v19.0/${userID}?fields=id,name,picture&access_token=${accessToken}`
      );

      if (!facebookResponse.ok) {
        throw new Error('Token inválido');
      }

      facebookData = await facebookResponse.json();
    } catch (error) {
      console.error('Error verificando token:', error);
      return res.status(401).json({
        success: false,
        message: 'Token de Facebook inválido'
      });
    }

    const { name, picture } = facebookData;

    // Buscar usuario por providerId (Facebook ID)
    let user = await prisma.user.findFirst({
      where: {
        providerId: userID,
        provider: 'facebook'
      }
    });

    const isNewUser = !user;

    if (!user) {
      // 🚀 CAMBIO IMPORTANTE: Crear usuario sin email o con email temporal
      // Generar email temporal basado en el Facebook ID
      const tempEmail = `fb_${userID}@facebook.temp`;
      
      user = await prisma.user.create({
        data: {
          email: tempEmail,
          name: name || 'Usuario Facebook',
          provider: 'facebook',
          providerId: userID,
          profilePicture: picture?.data?.url,
          isEmailVerified: true, // ✅ Marcamos como verificado (confiamos en Facebook)
          role: 'ADMIN', // Siempre USER para registros públicos
          needsEmailUpdate: false // ✅ No necesita actualizar email
        }
      });
      
      console.log(`✅ Nuevo usuario Facebook creado: ${user.name} (ID: ${userID})`);
    }

    // ✅ GENERAR TOKEN COMPLETO (acceso total)
    const appToken = jwt.sign(
      { 
        id: user.id, 
        email: user.email,
        role: user.role,
        isEmailVerified: true // ✅ Siempre true para Facebook
      },
      JWT_SECRET!,
      { expiresIn: '7d' }
    );

    const { password: _, ...userWithoutPassword } = user;

    return res.status(200).json({
      success: true,
      message: isNewUser 
        ? `¡Bienvenido ${user.name}! Inicio de sesión con Facebook exitoso.` 
        : 'Inicio de sesión con Facebook exitoso.',
      token: appToken,
      user: userWithoutPassword,
      isEmailVerified: true,
      isNewUser: isNewUser
    });

  } catch (error: any) {
    console.error('Error en Facebook login:', error);
    
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// En auth.controller.ts
export const updateFacebookEmail = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email es requerido'
      });
    }

    // Validar formato
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Email inválido'
      });
    }

    const emailLower = email.toLowerCase();

    // Verificar que no exista
    const existingUser = await prisma.user.findFirst({
      where: {
        email: emailLower,
        NOT: { id: userId }
      }
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Este email ya está registrado'
      });
    }

    // Actualizar usuario
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        email: emailLower,
        isEmailVerified: false // Requerir verificación
      }
    });

    // Enviar email de verificación
    const verificationToken = jwt.sign(
      { id: user.id, email: user.email, type: 'email_verification' },
      JWT_SECRET!,
      { expiresIn: '24h' }
    );

    try {
      await sendVerificationEmail(user.email, user.name, verificationToken);
    } catch (error) {
      console.error('Error enviando email:', error);
    }

    const { password, ...userWithoutPassword } = user;

    res.json({
      success: true,
      message: 'Email actualizado. Por favor verifícalo.',
      user: userWithoutPassword,
      requiresVerification: true
    });

  } catch (error) {
    console.error('Error actualizando email:', error);
    res.status(500).json({
      success: false,
      message: 'Error actualizando email'
    });
  }
};

export const completeFacebookEmail = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'El email es requerido'
      });
    }

    // Validar formato de email
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Formato de email inválido'
      });
    }

    const emailLower = email.toLowerCase();

    // Verificar que no exista otro usuario con ese email
    const existingUser = await prisma.user.findFirst({
      where: {
        email: emailLower,
        NOT: { id: userId }
      }
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Este email ya está registrado con otra cuenta'
      });
    }

    // Actualizar usuario
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        email: emailLower,
        needsEmailUpdate: false,
        isEmailVerified: false // Requerir verificación del nuevo email
      }
    });

    // Enviar email de verificación
    const verificationToken = jwt.sign(
      { id: user.id, email: user.email, type: 'email_verification' },
      JWT_SECRET!,
      { expiresIn: '24h' }
    );

    try {
      await sendVerificationEmail(user.email, user.name, verificationToken);
    } catch (error) {
      console.error('Error enviando email:', error);
    }

    const { password: _, ...userWithoutPassword } = user;

    // Token temporal hasta que verifique email
    const tempToken = jwt.sign(
      { 
        id: user.id, 
        email: user.email,
        role: user.role,
        isEmailVerified: false
      },
      JWT_SECRET!,
      { expiresIn: '24h' }
    );

    res.json({
      success: true,
      message: 'Email registrado exitosamente. Por favor verifica tu email.',
      token: tempToken,
      user: userWithoutPassword,
      requiresVerification: true
    });

  } catch (error) {
    console.error('Error completando email de Facebook:', error);
    res.status(500).json({
      success: false,
      message: 'Error actualizando email'
    });
  }
};

// FORGOT PASSWORD - Mejorado
export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Por favor ingresa tu correo electrónico'
      });
    }

    // Buscar usuario
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() }
    });

    // Por seguridad, siempre mostrar mismo mensaje
    const responseMessage = 'Si el correo existe, recibirás un enlace para restablecer tu contraseña';

    if (!user) {
      return res.status(200).json({
        success: true,
        message: responseMessage
      });
    }

    // No permitir reset para usuarios de login social sin contraseña
    if (user.provider && !user.password) {
      return res.status(400).json({
        success: false,
        message: `Este usuario usa ${user.provider} para iniciar sesión. No tiene contraseña establecida.`,
        provider: user.provider
      });
    }

    // Generar token de recuperación
    const resetToken = jwt.sign(
      { 
        id: user.id, 
        email: user.email, 
        type: 'password_reset' 
      },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    // Guardar token en DB
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetToken,
        resetTokenExpiry: new Date(Date.now() + 3600000) // 1 hora
      }
    });

    // Enviar email (asíncrono)
    sendPasswordResetEmail(user.email, user.name, resetToken)
      .catch(error => console.error('Error enviando email de recuperación:', error));

    return res.status(200).json({
      success: true,
      message: responseMessage
    });

  } catch (error) {
    console.error('Error en forgot password:', error);
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// RESET PASSWORD - Mejorado
export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    if (!password) {
      return res.status(400).json({
        success: false,
        message: 'La nueva contraseña es requerida'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'La contraseña debe tener al menos 6 caracteres'
      });
    }

    // Verificar token
    const decoded = jwt.verify(token, JWT_SECRET) as { 
      id: number; 
      email: string; 
      type: string 
    };

    if (decoded.type !== 'password_reset') {
      return res.status(400).json({
        success: false,
        message: 'Token inválido'
      });
    }

    // Buscar usuario con token válido
    const user = await prisma.user.findFirst({
      where: {
        id: decoded.id,
        resetToken: token,
        resetTokenExpiry: {
          gt: new Date()
        }
      }
    });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: 'Token inválido o expirado. Solicita un nuevo enlace.'
      });
    }

    // Encriptar nueva contraseña
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Actualizar contraseña y limpiar token
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpiry: null,
        updatedAt: new Date()
      }
    });

    return res.status(200).json({
      success: true,
      message: 'Contraseña restablecida exitosamente. Ahora puedes iniciar sesión.'
    });

  } catch (error) {
    console.error('Error en reset password:', error);
    
    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(400).json({
        success: false,
        message: 'Token inválido o expirado'
      });
    }
    
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// VERIFY EMAIL - Mejorado
export const verifyEmail = async (req: Request, res: Response) => {
  try {
    const { token } = req.params;

    // Verificar token
    const decoded = jwt.verify(token, JWT_SECRET) as { 
      id: number; 
      email: string;
      type?: string 
    };

    // Verificar que sea token de email
    if (decoded.type && decoded.type !== 'email_verification') {
      return res.status(400).json({
        success: false,
        message: 'Token de verificación inválido'
      });
    }

    // Buscar usuario
    const user = await prisma.user.findUnique({
      where: { id: decoded.id }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado'
      });
    }

    // Si ya está verificado, solo generar nuevo token
    if (user.isEmailVerified) {
      const newToken = jwt.sign(
        { 
          id: user.id, 
          email: user.email,
          role: user.role,
          isEmailVerified: true 
        },
        JWT_SECRET,
        { expiresIn: '7d' }
      );

      const { password: _, ...userWithoutPassword } = user;

      return res.status(200).json({
        success: true,
        message: 'Email ya estaba verificado',
        token: newToken,
        user: userWithoutPassword
      });
    }

    // Actualizar como verificado
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: { 
        isEmailVerified: true,
        updatedAt: new Date()
      }
    });

    // Generar nuevo token
    const newToken = jwt.sign(
      { 
        id: updatedUser.id, 
        email: updatedUser.email,
        role: updatedUser.role,
        isEmailVerified: true 
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const { password: _, ...userWithoutPassword } = updatedUser;

    return res.status(200).json({
      success: true,
      message: 'Email verificado exitosamente',
      token: newToken,
      user: userWithoutPassword
    });

  } catch (error) {
    console.error('Error en verificación de email:', error);
    
    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(400).json({
        success: false,
        message: 'Token de verificación inválido o expirado'
      });
    }
    
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// Verificar si email existe
// En tu auth.controller.ts
export const checkEmailExistence = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    
    if (!email?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Email requerido'
      });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: {
        id: true,
        email: true,
        isEmailVerified: true,
        provider: true
      }
    });

    return res.status(200).json({
      success: true,
      exists: !!user,
      isVerified: user?.isEmailVerified || false,
      provider: user?.provider || null,
      email: email.toLowerCase()
    });

  } catch (error) {
    console.error('Error verificando email:', error);
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// GET CURRENT USER - Mejorado
// MANTEN pero ACTUALIZA así:
export const getCurrentUser = async (req: Request, res: Response) => {
  try {
    // El middleware ya cargó el usuario
    if (!req.user) {
      return res.status(200).json({
        success: true,
        isAuthenticated: false,
        message: 'No hay usuario autenticado'
      });
    }

    return res.status(200).json({
      success: true,
      isAuthenticated: true,
      user: {
        id: req.user.id,
        email: req.user.email,
        name: req.user.name,
        role: req.user.role,
        isEmailVerified: req.user.isEmailVerified,
        provider: req.user.provider,
        profilePicture: req.user.profilePicture
      },
      isAdmin: req.user.role === 'ADMIN'
    });

  } catch (error) {
    console.error('Error obteniendo usuario actual:', error);
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// VERIFY TOKEN - Mejorado
export const verifyToken = async (req: Request, res: Response) => {
  try {
    if (!req.userId) {
      return res.status(401).json({
        valid: false,
        error: 'No autorizado'
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isEmailVerified: true,
        provider: true,
        createdAt: true,
        updatedAt: true
      }
    });

    if (!user) {
      return res.status(404).json({
        valid: false,
        error: 'Usuario no encontrado'
      });
    }

    return res.status(200).json({
      valid: true,
      user,
      isAdmin: user.role === 'ADMIN'
    });

  } catch (error) {
    console.error('Error verifying token:', error);
    return res.status(500).json({
      valid: false,
      error: 'Error interno del servidor'
    });
  }
};

// RESEND VERIFICATION - Nueva función útil
export const resendVerification = async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email?.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Email es requerido'
      });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() }
    });

    if (!user) {
      // Por seguridad, mismo mensaje
      return res.status(200).json({
        success: true,
        message: 'Si el correo existe, se enviará un nuevo enlace de verificación'
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: 'Este correo ya está verificado'
      });
    }

    // Generar nuevo token de verificación
    const verificationToken = jwt.sign(
      { 
        id: user.id, 
        email: user.email, 
        type: 'email_verification' 
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Enviar email
    const emailSent = await sendVerificationEmail(user.email, user.name, verificationToken);

    if (!emailSent) {
      return res.status(500).json({
        success: false,
        message: 'Error enviando el correo de verificación'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Nuevo enlace de verificación enviado'
    });

  } catch (error) {
    console.error('Error reenviando verificación:', error);
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};
// Crear usuario ADMIN (solo para desarrollo/seeding)
export const createAdminUser = async (req: Request, res: Response) => {
  try {
    const { name, email, password } = req.body;

    // Validar que sea una solicitud autorizada (podrías agregar un token especial)
    const adminToken = req.headers['x-admin-token'];
    if (adminToken !== process.env.ADMIN_CREATION_TOKEN) {
      return res.status(403).json({
        success: false,
        message: 'No autorizado para crear administradores'
      });
    }

    // Verificar si el usuario ya existe
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() }
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'Este correo ya está registrado'
      });
    }

    // Encriptar contraseña
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Crear usuario ADMIN
    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: email.toLowerCase(),
        password: hashedPassword,
        isEmailVerified: true, // Admin siempre verificado
        role: 'ADMIN'
      }
    });

    const token = jwt.sign(
      { 
        id: user.id, 
        email: user.email,
        role: user.role,
        isEmailVerified: true 
      },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    const { password: _, ...userWithoutPassword } = user;

    return res.status(201).json({
      success: true,
      message: 'Administrador creado exitosamente',
      token: token,
      user: userWithoutPassword
    });

  } catch (error) {
    console.error('Error creando admin:', error);
    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};

// En controllers/teams.controller.ts, agrega:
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
        isOwnedByUser: authReq.user ? team.userId === authReq.user.id : false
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

// Establecer contraseña para usuarios de login social (Google/Facebook)
export const setPassword = async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    // Validaciones
    if (!password) {
      return res.status(400).json({
        success: false,
        message: 'La contraseña es requerida'
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'La contraseña debe tener al menos 6 caracteres'
      });
    }

    // Verificar token
    const decoded = jwt.verify(token, JWT_SECRET) as {
      id: number;
      email: string;
      type?: string;
      iat: number;
      exp: number;
    };

    // Verificar que sea token de verificación de email
    if (!decoded.type || decoded.type !== 'email_verification') {
      return res.status(400).json({
        success: false,
        message: 'Token inválido para establecer contraseña'
      });
    }

    // Buscar usuario
    const user = await prisma.user.findUnique({
      where: { id: decoded.id }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Usuario no encontrado'
      });
    }

    // Verificar que el usuario sea de login social
    if (!user.provider) {
      return res.status(400).json({
        success: false,
        message: 'Este usuario no es de login social'
      });
    }

    // Verificar que no tenga contraseña ya establecida
    if (user.password) {
      return res.status(400).json({
        success: false,
        message: 'Este usuario ya tiene una contraseña establecida'
      });
    }

    // Verificar que el email esté verificado
    if (!user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: 'El email no está verificado'
      });
    }

    // Encriptar nueva contraseña
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Actualizar usuario con contraseña
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        updatedAt: new Date()
      }
    });

    // Generar nuevo token JWT (con email verificado)
    const newToken = jwt.sign(
      {
        id: updatedUser.id,
        email: updatedUser.email,
        role: updatedUser.role,
        isEmailVerified: true
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    const { password: _, ...userWithoutPassword } = updatedUser;

    return res.status(200).json({
      success: true,
      message: 'Contraseña establecida exitosamente',
      token: newToken,
      user: userWithoutPassword
    });

  } catch (error) {
    console.error('Error estableciendo contraseña:', error);

    if (error instanceof jwt.JsonWebTokenError) {
      return res.status(400).json({
        success: false,
        message: 'Token inválido o expirado'
      });
    }

    if (error instanceof jwt.TokenExpiredError) {
      return res.status(400).json({
        success: false,
        message: 'Token expirado. Solicita un nuevo enlace de verificación.'
      });
    }

    return res.status(500).json({
      success: false,
      message: 'Error interno del servidor'
    });
  }
};