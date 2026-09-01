import { describe, expect, it, vi } from 'vitest';
import type { Redis } from 'ioredis';
import { RedisLeaderboardRepository } from '../../src/infrastructure/repositories/redis-leaderboard-repository.js';

describe('RedisLeaderboardRepository', () => {
  it('adds a settlement score atomically once per match and player', async () => {
    const evalCommand = vi.fn().mockResolvedValue(1);
    const redis = { eval: evalCommand } as unknown as Redis;
    const repository = new RedisLeaderboardRepository(redis);

    await repository.addScoreOnce('match-1', 'user-1', 4);

    expect(evalCommand).toHaveBeenCalledWith(
      expect.stringContaining('ZINCRBY'),
      2,
      'link-duel:leaderboard:score',
      'link-duel:leaderboard:settled:match-1:user-1',
      '4',
      'user-1',
    );
  });
});
