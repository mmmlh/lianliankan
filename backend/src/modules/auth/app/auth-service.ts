import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type { UserRepository } from '../ports/user-repository.js';

export type TokenPayload = {
  sub: string;
  displayName: string;
};

export type LoginResult = {
  token: string;
  user: {
    id: string;
    email: string;
    displayName: string;
  };
};

export type PasswordHasher = (password: string) => Promise<string>;

export class AuthError extends Error {
  public readonly code = 'AUTH_INVALID_CREDENTIALS';

  public constructor() {
    super('Invalid email or password');
  }
}

export class AuthValidationError extends Error {
  public readonly code = 'AUTH_INVALID_REQUEST';

  public constructor(message: string) {
    super(message);
  }
}

export class AuthEmailExistsError extends Error {
  public readonly code = 'AUTH_EMAIL_EXISTS';

  public constructor() {
    super('Email is already registered');
  }
}

export class AuthService {
  public constructor(
    private readonly users: UserRepository,
    private readonly signToken: (payload: TokenPayload) => string,
    private readonly hashPassword: PasswordHasher = (password) => bcrypt.hash(password, 10),
    private readonly createUserId: () => string = randomUUID,
  ) {}

  async register(email: string, password: string, displayName?: string): Promise<LoginResult> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new AuthValidationError('A valid email is required');
    }
    if (password.length < 8) {
      throw new AuthValidationError('Password must be at least 8 characters');
    }
    const existingUser = await this.users.findByEmail(normalizedEmail);
    if (existingUser) {
      throw new AuthEmailExistsError();
    }
    const normalizedDisplayName = displayName?.trim() || normalizedEmail.split('@')[0];
    if (normalizedDisplayName.length < 1 || normalizedDisplayName.length > 40) {
      throw new AuthValidationError('Display name must be between 1 and 40 characters');
    }
    const user = {
      id: this.createUserId(),
      email: normalizedEmail,
      passwordHash: await this.hashPassword(password),
      displayName: normalizedDisplayName,
    };
    await this.users.create(user);
    return {
      token: this.signToken({ sub: user.id, displayName: user.displayName }),
      user: { id: user.id, email: user.email, displayName: user.displayName },
    };
  }

  async login(email: string, password: string): Promise<LoginResult> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.users.findByEmail(normalizedEmail);
    if (!user || !(await this.users.verifyPassword(user.id, password))) {
      throw new AuthError();
    }

    return {
      token: this.signToken({ sub: user.id, displayName: user.displayName }),
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
      },
    };
  }
}
