import type { FinishReason } from '../../settlement/domain/settlement.js';

export type MatchStatus = 'WAITING' | 'READY' | 'PLAYING' | 'FINISHED' | 'ABORTED';

export type Match = {
  id: string;
  roomId: string;
  status: MatchStatus;
  startedAt: Date | null;
  finishedAt: Date | null;
  winnerId: string | null;
  settlementReason?: FinishReason | null;
  settlementVersion: number;
};
