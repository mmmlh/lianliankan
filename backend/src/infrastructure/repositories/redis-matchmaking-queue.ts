import type { Redis } from 'ioredis';
import type { MatchmakingQueue } from '../../modules/matchmaking/ports/matchmaking-queue.js';

const queueKey = 'link-duel:matchmaking:queue';
const lockKey = 'link-duel:matchmaking:lock';

export class RedisMatchmakingQueue implements MatchmakingQueue {
  public constructor(private readonly redis: Redis) {}

  async join(userId: string): Promise<string | null> {
    const lock = await this.redis.set(lockKey, userId, 'EX', 2, 'NX');
    if (lock !== 'OK') {
      throw new Error('MATCHMAKING_BUSY');
    }
    try {
      await this.redis.lrem(queueKey, 0, userId);
      const opponentId = await this.redis.lpop(queueKey);
      if (!opponentId || opponentId === userId) {
        await this.redis.rpush(queueKey, userId);
        return null;
      }
      return opponentId;
    } finally {
      await this.redis.del(lockKey);
    }
  }

  async leave(userId: string): Promise<void> {
    await this.redis.lrem(queueKey, 0, userId);
  }
}
