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

export class AuthError extends Error {
  public readonly code = 'AUTH_INVALID_CREDENTIALS';

  public constructor() {
    super('Invalid email or password');
  }
}

export class AuthService {
  public constructor(
    private readonly users: UserRepository,
    private readonly signToken: (payload: TokenPayload) => string,
  ) {}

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
