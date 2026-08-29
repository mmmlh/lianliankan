import type { MatchStatus } from '../../matchmaking/domain/match.js';
import type { Board, Position } from './types.js';

export type PlayerGameState = {
  userId: string;
  score: number;
  connected: boolean;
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
};
