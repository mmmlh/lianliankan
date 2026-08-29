export type FinishReason = 'BOARD_CLEARED' | 'NO_MOVES' | 'DISCONNECT_TIMEOUT';

export type SettlementResult = {
  matchId: string;
  winnerId: string | null;
  scores: Record<string, number>;
  reason: FinishReason;
};

export type LeaderboardEntry = {
  userId: string;
  score: number;
};
