export type MatchStatus = 'WAITING' | 'READY' | 'PLAYING' | 'FINISHED' | 'ABORTED';

export type Match = {
  id: string;
  roomId: string;
  status: MatchStatus;
  startedAt: Date | null;
  finishedAt: Date | null;
  winnerId: string | null;
  settlementVersion: number;
};
