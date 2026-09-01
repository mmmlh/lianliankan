import type { MatchStatus } from '../../matchmaking/domain/match.js';
import type { Board, Position } from './types.js';
import type { SettlementResult } from '../../settlement/domain/settlement.js';

export type PlayerGameState = {
  userId: string;
  score: number;
  connected: boolean;
  connectionId?: string | null;
  selected: Position | null;
};

export type GameState = {
  matchId: string;
  roomId: string;
  board: Board;
  players: Record<string, PlayerGameState>;
  status: MatchStatus;
  readyPlayers?: string[];
  updatedAt: string;
  settlementApplied: boolean;
  settlement?: SettlementResult;
};
