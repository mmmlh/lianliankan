import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuthService } from '../../src/modules/auth/app/auth-service.js';
import { createApp } from '../../src/shared/http/app.js';
import { InMemoryLeaderboardRepository, InMemoryUserRepository } from '../support/in-memory-repositories.js';

function createTestApp() {
  const users = new InMemoryUserRepository();
  users.add({ id: 'user-1', email: 'player_a@example.com', passwordHash: 'Test123456!', displayName: 'Player A' });
  return createApp({
    auth: new AuthService(users, () => 'signed-token'),
    verifyToken: (token) => ({ sub: String(token), displayName: 'Player A' }),
    matchmaking: {
      join: async () => ({ status: 'waiting' as const }),
      leave: async () => {},
      status: async () => ({ status: 'matched' as const, roomId: 'room-1', matchId: 'match-1' }),
    },
    rooms: {
      getState: async () => ({ id: 'room-1', matchId: 'match-1', playerIds: ['user-1', 'user-2'], status: 'READY' as const }),
    },
    leaderboard: new InMemoryLeaderboardRepository(),
  });
}

describe('authenticated matchmaking API', () => {
  it('reports dependency health failures with a 503 response', async () => {
    const app = createApp({
      auth: new AuthService(new InMemoryUserRepository(), () => 'signed-token'),
      health: async () => {
        throw new Error('redis unavailable');
      },
    });

    const response = await request(app).get('/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'error' });
  });

  it('uses the authenticated user for matchmaking', async () => {
    const response = await request(createTestApp())
      .post('/api/v1/matchmaking/join')
      .set('Authorization', 'Bearer user-1');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: { status: 'waiting' }, error: null });
  });

  it('returns leaderboard entries through the versioned API', async () => {
    const response = await request(createTestApp()).get('/api/v1/leaderboard?limit=5');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: [], error: null });
  });

  it('returns the authenticated player matchmaking status', async () => {
    const response = await request(createTestApp())
      .get('/api/v1/matchmaking/status')
      .set('Authorization', 'Bearer user-1');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      data: { status: 'matched', roomId: 'room-1', matchId: 'match-1' },
      error: null,
    });
  });
});
