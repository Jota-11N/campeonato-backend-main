import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function markAllUsersVerified() {
  console.log('🔄 Marcando todos los usuarios como verificados...');
  
  const result = await prisma.user.updateMany({
    where: {
      isEmailVerified: false
    },
    data: {
      isEmailVerified: true
    }
  });

  console.log(`✅ ${result.count} usuarios marcados como verificados`);
  
  await prisma.$disconnect();
  process.exit(0);
}

markAllUsersVerified().catch(console.error);