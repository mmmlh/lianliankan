import type { GameState } from '../domain/game-state.js';

export interface GameStateStore {
  get(matchId: string): Promise<GameState | null>;
  save(matchId: string, state: GameState, ttlSeconds: number): Promise<void>;
  delete(matchId: string): Promise<void>;
}
