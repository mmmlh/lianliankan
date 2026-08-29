import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../src/modules/auth/app/auth-service.js';
import { createApp } from '../../src/shared/http/app.js';
import { InMemoryUserRepository } from '../support/in-memory-repositories.js';

function createTestApp() {
  const users = new InMemoryUserRepository();
  users.add({
    id: 'user-1',
    email: 'player_a@example.com',
    passwordHash: 'Test123456!',
    displayName: 'Player A',
  });
  return createApp({
    auth: new AuthService(users, () => 'signed-token'),
  });
}

describe('POST /api/v1/auth/login', () => {
  it('returns a successful API response for valid credentials', async () => {
    const response = await request(createTestApp())
      .post('/api/v1/auth/login')
      .send({ email: 'PLAYER_A@EXAMPLE.COM', password: 'Test123456!' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: {
        token: 'signed-token',
        user: { id: 'user-1', email: 'player_a@example.com', displayName: 'Player A' },
      },
      error: null,
    });
  });

  it('returns a stable error shape for invalid credentials', async () => {
    const response = await request(createTestApp())
      .post('/api/v1/auth/login')
      .send({ email: 'player_a@example.com', password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body.data).toBeNull();
    expect(response.body.error.code).toBe('AUTH_INVALID_CREDENTIALS');
  });
});
