import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { MatchLock } from '../../modules/game/ports/match-lock.js';

const releaseScript = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export class MatchLockError extends Error {
  public constructor(
    public readonly code = 'GAME_BUSY',
    message = 'Game is busy processing another move',
  ) {
    super(message);
  }
}

export class RedisMatchLock implements MatchLock {
  public constructor(
    private readonly redis: Redis,
    private readonly ttlMs = 10_000,
    private readonly keyPrefix = 'link-duel:match',
    private readonly busyCode = 'GAME_BUSY',
  ) {}

  async runExclusive<T>(matchId: string, action: () => Promise<T>): Promise<T> {
    const key = `${this.keyPrefix}:${matchId}:lock`;
    const token = randomUUID();
    const acquired = await this.redis.set(key, token, 'PX', this.ttlMs, 'NX');
    if (acquired !== 'OK') {
      throw new MatchLockError(
        this.busyCode,
        this.busyCode === 'MATCHMAKING_BUSY' ? 'Matchmaking is busy, please retry' : undefined,
      );
    }
    try {
      return await action();
    } finally {
      await this.redis.eval(releaseScript, 1, key, token);
    }
  }
}
