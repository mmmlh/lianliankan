import type { LeaderboardEntry } from '../domain/settlement.js';

export interface LeaderboardRepository {
  addScore(userId: string, score: number): Promise<void>;
  addScoreOnce(matchId: string, userId: string, score: number): Promise<void>;
  top(limit: number): Promise<LeaderboardEntry[]>;
}
