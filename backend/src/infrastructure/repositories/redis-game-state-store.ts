import type { Redis } from 'ioredis';
import type { GameState } from '../../modules/game/domain/game-state.js';
import type { GameStateStore } from '../../modules/game/ports/game-state-store.js';

const keyFor = (matchId: string): string => `link-duel:match:${matchId}:state`;

export class RedisGameStateStore implements GameStateStore {
  public constructor(private readonly redis: Redis) {}

  async get(matchId: string): Promise<GameState | null> {
    const value = await this.redis.get(keyFor(matchId));
    return value ? JSON.parse(value) as GameState : null;
  }

  async save(matchId: string, state: GameState, ttlSeconds: number): Promise<void> {
    await this.redis.multi()
      .set(keyFor(matchId), JSON.stringify(state))
      .expire(keyFor(matchId), ttlSeconds)
      .exec();
  }

  async delete(matchId: string): Promise<void> {
    await this.redis.del(keyFor(matchId));
  }
}
