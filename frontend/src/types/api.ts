export type ApiResponse<T> = {
  data: T | null;
  error: { code: string; message: string } | null;
};

export type User = {
  id: string;
  email: string;
  displayName: string;
};

export type LoginResult = {
  token: string;
  user: User;
};

export type MatchResult =
  | { status: 'waiting' }
  | { status: 'matched'; roomId: string; matchId: string };

export type SettlementResult = {
  matchId: string;
  winnerId: string | null;
  scores: Record<string, number>;
  reason: 'BOARD_CLEARED' | 'NO_MOVES' | 'DISCONNECT_TIMEOUT';
};

export type LeaderboardEntry = {
  userId: string;
  score: number;
};

export type RoomState = {
  id: string;
  matchId: string;
  playerIds: string[];
  status: 'WAITING' | 'READY' | 'PLAYING' | 'FINISHED' | 'ABORTED';
};
