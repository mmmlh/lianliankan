import bcrypt from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import type { User } from '../../modules/auth/domain/user.js';
import type { UserRepository } from '../../modules/auth/ports/user-repository.js';

function toUser(user: { id: string; email: string; passwordHash: string; displayName: string }): User {
  return {
    id: user.id,
    email: user.email,
    passwordHash: user.passwordHash,
    displayName: user.displayName,
  };
}

export class PrismaUserRepository implements UserRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  async create(user: User): Promise<void> {
    await this.prisma.user.create({ data: user });
  }

  async findByEmail(email: string): Promise<User | null> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    return user ? toUser(user) : null;
  }

  async verifyPassword(userId: string, password: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    return user ? bcrypt.compare(password, user.passwordHash) : false;
  }
}
