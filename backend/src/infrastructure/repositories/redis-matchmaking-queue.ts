import { randomUUID } from 'node:crypto';
import type { Redis } from 'ioredis';
import type { MatchmakingQueue } from '../../modules/matchmaking/ports/matchmaking-queue.js';

const queueKey = 'link-duel:matchmaking:waiting';
const lockKey = 'link-duel:matchmaking:lock';
const waitingTimeoutMs = 90_000;
const releaseScript = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export class RedisMatchmakingQueue implements MatchmakingQueue {
  public constructor(private readonly redis: Redis) {}

  async join(userId: string): Promise<string | null> {
    const token = randomUUID();
    const lock = await this.redis.set(lockKey, token, 'PX', 2_000, 'NX');
    if (lock !== 'OK') {
      throw new MatchmakingBusyError();
    }
    try {
      await this.redis.zremrangebyscore(queueKey, '-inf', Date.now() - waitingTimeoutMs);
      await this.redis.zrem(queueKey, userId);
      const [opponentId] = await this.redis.zrange(queueKey, 0, 0);
      if (!opponentId) {
        await this.redis.zadd(queueKey, Date.now(), userId);
        return null;
      }
      await this.redis.zrem(queueKey, opponentId);
      return opponentId;
    } finally {
      await this.redis.eval(releaseScript, 1, lockKey, token);
    }
  }

  async leave(userId: string): Promise<void> {
    await this.redis.zrem(queueKey, userId);
  }

  async requeue(userId: string): Promise<void> {
    await this.redis.zadd(queueKey, Date.now(), userId);
  }

  async touch(userId: string): Promise<void> {
    if ((await this.redis.zscore(queueKey, userId)) !== null) {
      await this.redis.zadd(queueKey, Date.now(), userId);
    }
  }
}

export class MatchmakingBusyError extends Error {
  public readonly code = 'MATCHMAKING_BUSY';

  public constructor() {
    super('Matchmaking is busy, please retry');
  }
}
