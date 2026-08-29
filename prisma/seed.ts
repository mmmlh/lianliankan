import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';

config({ path: '../.env' });

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash('Test123456!', 10);
  const players = [
    { email: 'player_a@example.com', displayName: 'Player A' },
    { email: 'player_b@example.com', displayName: 'Player B' },
  ];

  for (const player of players) {
    await prisma.user.upsert({
      where: { email: player.email },
      update: { passwordHash, displayName: player.displayName },
      create: { ...player, passwordHash },
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
