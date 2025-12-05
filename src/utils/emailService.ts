import nodemailer from 'nodemailer';

// Configurar transporter con tus credenciales de .env
const createTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.MAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.MAIL_PORT || '587'),
    secure: false, // true para 465, false para otros puertos
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS
    },
    tls: {
      rejectUnauthorized: false // Solo para desarrollo
    }
  });
};

// Función para enviar email de verificación
export const sendVerificationEmail = async (email: string, name: string, token: string) => {
  const verificationUrl = `${process.env.FRONTEND_URL || 'https://localhost:3000'}/verify-email/${token}`;
  const mailOptions = {
    from: `"UNAJMA Deportes" <${process.env.MAIL_USER}>`,
    to: email,
    subject: '✅ Verifica tu cuenta - UNAJMA Deportes',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Verifica tu cuenta</title>
        <style>
          body { font-family: Arial, sans-serif; background-color: #f4f7fa; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 10px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.1); }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 30px; text-align: center; color: white; }
          .header h1 { margin: 0; font-size: 28px; font-weight: bold; }
          .header p { margin: 10px 0 0; opacity: 0.9; }
          .content { padding: 40px 30px; color: #333; }
          .button { display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; text-decoration: none; padding: 15px 30px; border-radius: 50px; font-weight: bold; font-size: 16px; margin: 20px 0; }
          .footer { background-color: #f8f9fa; padding: 20px 30px; text-align: center; color: #666; font-size: 14px; border-top: 1px solid #eee; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎉 ¡Bienvenido a UNAJMA Deportes!</h1>
            <p>Estamos emocionados de tenerte en nuestra comunidad deportiva</p>
          </div>
          <div class="content">
            <p>Hola <strong>${name}</strong>,</p>
            <p>Gracias por registrarte en el Sistema de Gestión Deportiva de la Universidad Nacional José María Arguedas.</p>
            <p>Para comenzar a usar todas las funciones, por favor verifica tu cuenta haciendo clic en el siguiente botón:</p>
            
            <div style="text-align: center;">
              <a href="${verificationUrl}" class="button">✅ Verificar mi cuenta</a>
            </div>
            
            <p>O copia y pega este enlace en tu navegador:</p>
            <p style="word-break: break-all; color: #667eea; background-color: #f8f9fa; padding: 10px; border-radius: 5px; font-size: 14px;">
              ${verificationUrl}
            </p>
            
            <p><strong>Importante:</strong> Este enlace expirará en 24 horas.</p>
            <p>Si no solicitaste esta cuenta, puedes ignorar este mensaje.</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Universidad Nacional José María Arguedas</p>
            <p>Dirección de Bienestar Universitario<br>
            Sistema de Gestión Deportiva</p>
          </div>
        </div>
      </body>
      </html>
    `,
  };

  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail(mailOptions);
    
    console.log('📧 Email de verificación enviado a:', email);
    console.log('📧 Message ID:', info.messageId);
    
    return true;
  } catch (error) {
    console.error('❌ Error enviando email de verificación:', error);
    // No lanzar error para no romper el registro
    return false;
  }
};

// Función para enviar email de recuperación de contraseña
export const sendPasswordResetEmail = async (email: string, name: string, token: string) => {
  const resetUrl = `${process.env.FRONTEND_URL || 'https://localhost:3000'}/reset-password?token=${token}`;
  
  const mailOptions = {
    from: `"UNAJMA Deportes" <${process.env.MAIL_USER}>`,
    to: email,
    subject: '🔄 Restablece tu contraseña - UNAJMA Deportes',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; background-color: #f4f7fa; }
          .container { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 10px; padding: 30px; box-shadow: 0 4px 20px rgba(0,0,0,0.1); }
          .header { text-align: center; margin-bottom: 30px; }
          .button { display: inline-block; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; text-decoration: none; padding: 12px 25px; border-radius: 5px; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>🔄 Restablecimiento de Contraseña</h2>
          </div>
          <p>Hola <strong>${name}</strong>,</p>
          <p>Recibimos una solicitud para restablecer tu contraseña.</p>
          <p>Haz clic en el siguiente botón para crear una nueva contraseña:</p>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${resetUrl}" class="button">Crear nueva contraseña</a>
          </div>
          
          <p>O copia este enlace en tu navegador:</p>
          <p><code>${resetUrl}</code></p>
          
          <p><strong>⚠️ Este enlace expirará en 1 hora.</strong></p>
          <p>Si no solicitaste esto, puedes ignorar este correo.</p>
          <br>
          <p>Saludos,<br><strong>Equipo UNAJMA Deportes</strong></p>
        </div>
      </body>
      </html>
    `,
  };

  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail(mailOptions);
    
    console.log('📧 Email de recuperación enviado a:', email);
    console.log('📧 Message ID:', info.messageId);
    
    return true;
  } catch (error) {
    console.error('❌ Error enviando email de recuperación:', error);
    return false;
  }
};