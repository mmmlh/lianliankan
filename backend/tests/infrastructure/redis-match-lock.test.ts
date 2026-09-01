import { describe, expect, it, vi } from 'vitest';
import type { Redis } from 'ioredis';
import { RedisMatchLock } from '../../src/infrastructure/repositories/redis-match-lock.js';

describe('RedisMatchLock', () => {
  it('acquires and releases a match lock with an ownership token', async () => {
    const set = vi.fn().mockResolvedValue('OK');
    const evaluate = vi.fn().mockResolvedValue(1);
    const redis = { set, eval: evaluate } as unknown as Redis;
    const lock = new RedisMatchLock(redis, 5_000);

    await expect(lock.runExclusive('match-1', async () => 'done')).resolves.toBe('done');

    expect(set).toHaveBeenCalledWith(
      'link-duel:match:match-1:lock',
      expect.any(String),
      'PX',
      5_000,
      'NX',
    );
    expect(evaluate).toHaveBeenCalledWith(
      expect.stringContaining('DEL'),
      1,
      'link-duel:match:match-1:lock',
      expect.any(String),
    );
  });

  it('rejects when another instance owns the lock', async () => {
    const redis = { set: vi.fn().mockResolvedValue(null) } as unknown as Redis;
    const lock = new RedisMatchLock(redis, 5_000);

    await expect(lock.runExclusive('match-1', async () => undefined)).rejects.toMatchObject({
      code: 'GAME_BUSY',
    });
  });
});
