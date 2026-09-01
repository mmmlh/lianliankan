import type { Match } from '../domain/match.js';
import type { SettlementResult } from '../../settlement/domain/settlement.js';

export interface MatchRepository {
  create(match: Match, playerIds: string[]): Promise<void>;
  delete(matchId: string): Promise<void>;
  findById(matchId: string): Promise<Match | null>;
  startOnce(matchId: string, startedAt: Date): Promise<boolean>;
  finishOnce(matchId: string, result: SettlementResult): Promise<boolean>;
}
