import type { User } from '../domain/user.js';

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  verifyPassword(userId: string, password: string): Promise<boolean>;
}
