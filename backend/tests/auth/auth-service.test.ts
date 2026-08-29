import { describe, expect, it } from 'vitest';
import { AuthService, type TokenPayload } from '../../src/modules/auth/app/auth-service.js';
import { InMemoryUserRepository } from '../support/in-memory-repositories.js';

function createService(onToken: (payload: TokenPayload) => string = () => 'signed-token'): AuthService {
  const users = new InMemoryUserRepository();
  users.add({
    id: 'user-1',
    email: 'player_a@example.com',
    passwordHash: 'Test123456!',
    displayName: 'Player A',
  });
  return new AuthService(users, onToken);
}

describe('AuthService.login', () => {
  it('returns a token and public user data for valid credentials', async () => {
    let payload: TokenPayload | undefined;
    const service = createService((value) => {
      payload = value;
      return 'signed-token';
    });

    await expect(service.login('PLAYER_A@EXAMPLE.COM', 'Test123456!')).resolves.toEqual({
      token: 'signed-token',
      user: { id: 'user-1', email: 'player_a@example.com', displayName: 'Player A' },
    });
    expect(payload).toEqual({ sub: 'user-1', displayName: 'Player A' });
  });

  it('rejects an unknown email and wrong password with the same error code', async () => {
    const service = createService();

    await expect(service.login('missing@example.com', 'Test123456!')).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
    });
    await expect(service.login('player_a@example.com', 'wrong-password')).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
    });
  });
});

describe('AuthService.register', () => {
  it('creates a user with a hashed password and returns a token', async () => {
    const users = new InMemoryUserRepository();
    const service = new AuthService(users, () => 'signed-token', async () => 'hashed-password', () => 'user-2');

    await expect(service.register(' NewUser@Example.com ', 'Strong123!', 'New User')).resolves.toEqual({
      token: 'signed-token',
      user: { id: 'user-2', email: 'newuser@example.com', displayName: 'New User' },
    });
    await expect(users.findByEmail('newuser@example.com')).resolves.toMatchObject({
      passwordHash: 'hashed-password',
    });
  });

  it('rejects duplicate email registration', async () => {
    const users = new InMemoryUserRepository();
    users.add({ id: 'user-1', email: 'player_a@example.com', passwordHash: 'hash', displayName: 'Player A' });
    const service = new AuthService(users, () => 'signed-token', async () => 'hashed-password', () => 'user-2');

    await expect(service.register('PLAYER_A@example.com', 'Strong123!', 'Another')).rejects.toMatchObject({
      code: 'AUTH_EMAIL_EXISTS',
    });
  });
});
