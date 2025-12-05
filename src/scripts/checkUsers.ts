import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkUsers() {
  console.log('🔍 Verificando usuarios existentes...');
  
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      isEmailVerified: true,
      createdAt: true,
      provider: true
    }
  });

  console.log(`📊 Total de usuarios: ${users.length}`);
  
  users.forEach(user => {
    console.log(`📝 ${user.email}: verificado=${user.isEmailVerified}, provider=${user.provider}`);
  });

  await prisma.$disconnect();
}

checkUsers().catch(console.error);