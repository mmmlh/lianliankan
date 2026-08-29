import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/shared/config/env.js';

describe('loadEnv', () => {
  it('rejects missing required configuration', () => {
    expect(() => loadEnv({})).toThrowError('DATABASE_URL is required');
  });

  it('parses complete configuration into typed values', () => {
    expect(loadEnv({
      DATABASE_URL: 'mysql://localhost/link_duel',
      REDIS_URL: 'redis://localhost:6379',
      JWT_SECRET: 'local-secret',
      BACKEND_PORT: '3100',
    })).toEqual({
      databaseUrl: 'mysql://localhost/link_duel',
      redisUrl: 'redis://localhost:6379',
      jwtSecret: 'local-secret',
      backendPort: 3100,
    });
  });
});
