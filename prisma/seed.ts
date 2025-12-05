import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting seed...');

  try {
    // 1. Create admin user (temporary - will be created from app)
    console.log('Note: Admin user will be created from the application');
    
    // 2. Create example tournament
    console.log('Creating example tournament...');
    const tournament = await prisma.tournament.create({
      data: {
        name: 'Campeonato UNAJMA 2024',
        description: 'Torneo inter-facultades',
        type: 'SINGLE_CATEGORY',
        sportType: 'FOOTBALL',
        phaseType: 'LEAGUE',
        isPublic: true,
        status: 'PLANNING',
        userId: 1, // Temporary ID
      }
    });
    console.log('Tournament created:', tournament.name);

    // 3. Create category for the tournament
    console.log('Creating category...');
    const category = await prisma.category.create({
      data: {
        name: 'Fútbol',
        sportType: 'FOOTBALL',
        tournamentId: tournament.id
      }
    });
    console.log('Category created:', category.name);

    // 4. Create phase for the category
    console.log('Creating phase...');
    const phase = await prisma.phase.create({
      data: {
        name: 'Fase de Grupos',
        phaseType: 'LEAGUE',
        order: 1,
        categoryId: category.id
      }
    });
    console.log('Phase created:', phase.name);

    // 5. Create groups for the phase
    console.log('Creating groups...');
    const groups = ['Grupo A', 'Grupo B'];
    
    for (const groupName of groups) {
      const group = await prisma.group.create({
        data: {
          name: groupName,
          phaseId: phase.id
        }
      });
      console.log('Group created:', group.name);
    }

    console.log('');
    console.log('Seed completed successfully!');
    console.log('');
    console.log('Summary:');
    console.log('- Tournament: ' + tournament.name);
    console.log('- Category: ' + category.name);
    console.log('- Phase: ' + phase.name);
    console.log('- Groups: ' + groups.length);
    console.log('');
    console.log('Important:');
    console.log('1. Create admin user from the application');
    console.log('2. The userId in tournament is temporary (1)');
    console.log('3. Update userId when you have real admin user');

  } catch (error) {
    console.error('Error in seed:', error);
    throw error;
  }
}

main()
  .catch((e) => {
    console.error('Fatal error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.\();
  });
