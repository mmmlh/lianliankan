import type { Redis } from 'ioredis';
import type {
  MatchmakingResult,
  MatchmakingResultStore,
} from '../../modules/matchmaking/ports/matchmaking-result-store.js';

const keyPrefix = 'link-duel:matchmaking:result:';

export class RedisMatchmakingResultStore implements MatchmakingResultStore {
  public constructor(private readonly redis: Redis) {}

  async setForUser(userId: string, result: MatchmakingResult, ttlSeconds = 60 * 60): Promise<void> {
    await this.redis.set(`${keyPrefix}${userId}`, JSON.stringify(result), 'EX', ttlSeconds);
  }

  async getForUser(userId: string): Promise<MatchmakingResult | null> {
    const value = await this.redis.get(`${keyPrefix}${userId}`);
    return value ? (JSON.parse(value) as MatchmakingResult) : null;
  }

  async deleteForUser(userId: string): Promise<void> {
    await this.redis.del(`${keyPrefix}${userId}`);
  }
}
