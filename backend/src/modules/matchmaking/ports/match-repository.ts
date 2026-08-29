import type { Match } from '../domain/match.js';
import type { SettlementResult } from '../../settlement/domain/settlement.js';

export interface MatchRepository {
  create(match: Match): Promise<void>;
  findById(matchId: string): Promise<Match | null>;
  finishOnce(matchId: string, result: SettlementResult): Promise<boolean>;
}
