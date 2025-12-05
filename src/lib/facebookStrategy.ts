import passport from 'passport';
import { Strategy as FacebookStrategy, Profile } from 'passport-facebook';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Validar variables de entorno
const validateEnv = () => {
  const required = ['FACEBOOK_APP_ID', 'FACEBOOK_APP_SECRET', 'FACEBOOK_CALLBACK_URL'];
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    console.error('❌ Missing Facebook OAuth environment variables:', missing);
    return false;
  }
  return true;
};

if (validateEnv()) {
  passport.use(
    new FacebookStrategy(
      {
        clientID: process.env.FACEBOOK_APP_ID!,
        clientSecret: process.env.FACEBOOK_APP_SECRET!,
        callbackURL: process.env.FACEBOOK_CALLBACK_URL!,
        profileFields: ['id', 'emails', 'name', 'displayName'],
        enableProof: true
      },
      async (
        accessToken: string,
        refreshToken: string,
        profile: Profile,
        done: (error: Error | null, user?: any) => void
      ) => {
        try {
          const email = profile.emails?.[0]?.value;
          const name = profile.displayName || `${profile.name?.givenName} ${profile.name?.familyName}`;
          const facebookId = profile.id;
          
          if (!email) {
            return done(new Error('No email provided by Facebook'));
          }

          // Buscar usuario existente
          let user = await prisma.user.findFirst({
            where: {
              OR: [
                { email: email.toLowerCase() },
                { providerId: facebookId }
              ]
            }
          });

          if (user) {
            // Actualizar si es necesario
            if (!user.provider || user.provider === 'facebook') {
              user = await prisma.user.update({
                where: { id: user.id },
                data: {
                  provider: 'facebook',
                  providerId: facebookId,
                  isEmailVerified: true,
                  name: name.trim() || user.name
                }
              });
            }
          } else {
            // Crear nuevo usuario
            user = await prisma.user.create({
              data: {
                email: email.toLowerCase(),
                name: name.trim() || 'Usuario Facebook',
                provider: 'facebook',
                providerId: facebookId,
                isEmailVerified: true,
                role: 'USER'
              }
            });
          }

          return done(null, user);
        } catch (error) {
          console.error('Error in Facebook strategy:', error);
          return done(error as Error);
        }
      }
    )
  );
} else {
  console.warn('⚠️ Facebook OAuth deshabilitado por falta de variables de entorno');
}

export default passport;