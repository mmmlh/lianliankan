import type { User } from '../domain/user.js';

export interface UserRepository {
  create(user: User): Promise<void>;
  findByEmail(email: string): Promise<User | null>;
  verifyPassword(userId: string, password: string): Promise<boolean>;
}
