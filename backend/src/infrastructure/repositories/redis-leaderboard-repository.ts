import type { Redis } from 'ioredis';
import type { LeaderboardEntry } from '../../modules/settlement/domain/settlement.js';
import type { LeaderboardRepository } from '../../modules/settlement/ports/leaderboard-repository.js';

const leaderboardKey = 'link-duel:leaderboard:score';
const settlementScript = `
if redis.call('EXISTS', KEYS[2]) == 1 then
  return 0
end
redis.call('ZINCRBY', KEYS[1], ARGV[1], ARGV[2])
redis.call('SET', KEYS[2], '1')
return 1
`;

export class RedisLeaderboardRepository implements LeaderboardRepository {
  public constructor(private readonly redis: Redis) {}

  async addScore(userId: string, score: number): Promise<void> {
    await this.redis.zincrby(leaderboardKey, score, userId);
  }

  async addScoreOnce(matchId: string, userId: string, score: number): Promise<void> {
    await this.redis.eval(
      settlementScript,
      2,
      leaderboardKey,
      `link-duel:leaderboard:settled:${matchId}:${userId}`,
      String(score),
      userId,
    );
  }

  async top(limit: number): Promise<LeaderboardEntry[]> {
    const values = await this.redis.zrevrange(leaderboardKey, 0, Math.max(0, limit - 1), 'WITHSCORES');
    const entries: LeaderboardEntry[] = [];
    for (let index = 0; index < values.length; index += 2) {
      entries.push({ userId: values[index], score: Number(values[index + 1]) });
    }
    return entries;
  }
}
