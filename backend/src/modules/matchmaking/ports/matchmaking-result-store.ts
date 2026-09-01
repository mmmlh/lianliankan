export type MatchmakingResult = {
  roomId: string;
  matchId: string;
};

export interface MatchmakingResultStore {
  setForUser(userId: string, result: MatchmakingResult, ttlSeconds?: number): Promise<void>;
  getForUser(userId: string): Promise<MatchmakingResult | null>;
  deleteForUser(userId: string): Promise<void>;
}
