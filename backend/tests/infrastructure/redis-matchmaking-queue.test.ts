import { describe, expect, it, vi } from 'vitest';
import type { Redis } from 'ioredis';
import { RedisMatchmakingQueue } from '../../src/infrastructure/repositories/redis-matchmaking-queue.js';

describe('RedisMatchmakingQueue', () => {
  it('stores waiting players with timestamps and releases only its own lock', async () => {
    const set = vi.fn().mockResolvedValue('OK');
    const removeStale = vi.fn().mockResolvedValue(0);
    const removeUser = vi.fn().mockResolvedValue(1);
    const range = vi.fn().mockResolvedValue([]);
    const add = vi.fn().mockResolvedValue(1);
    const evaluate = vi.fn().mockResolvedValue(1);
    const redis = {
      set,
      zremrangebyscore: removeStale,
      zrem: removeUser,
      zrange: range,
      zadd: add,
      eval: evaluate,
    } as unknown as Redis;
    const queue = new RedisMatchmakingQueue(redis);

    await expect(queue.join('user-1')).resolves.toBeNull();

    expect(set).toHaveBeenCalledWith(
      'link-duel:matchmaking:lock',
      expect.any(String),
      'PX',
      2_000,
      'NX',
    );
    expect(removeStale).toHaveBeenCalledWith(
      'link-duel:matchmaking:waiting',
      '-inf',
      expect.any(Number),
    );
    expect(add).toHaveBeenCalledWith('link-duel:matchmaking:waiting', expect.any(Number), 'user-1');
    expect(evaluate).toHaveBeenCalledWith(
      expect.stringContaining('DEL'),
      1,
      'link-duel:matchmaking:lock',
      expect.any(String),
    );
  });

  it('refreshes an existing waiting player without adding unknown users', async () => {
    const score = vi.fn().mockResolvedValue('123');
    const add = vi.fn().mockResolvedValue(1);
    const redis = { zscore: score, zadd: add } as unknown as Redis;
    const queue = new RedisMatchmakingQueue(redis);

    await queue.touch('user-1');
    expect(add).toHaveBeenCalledWith('link-duel:matchmaking:waiting', expect.any(Number), 'user-1');

    score.mockResolvedValue(null);
    await queue.touch('user-2');
    expect(add).toHaveBeenCalledTimes(1);
  });
});
