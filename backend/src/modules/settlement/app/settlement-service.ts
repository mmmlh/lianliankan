import type { GameStateStore } from '../../game/ports/game-state-store.js';
import type { MatchRepository } from '../../matchmaking/ports/match-repository.js';
import type { FinishReason, SettlementResult } from '../domain/settlement.js';
import type { LeaderboardRepository } from '../ports/leaderboard-repository.js';
import { calculateSettlement } from './scoring-policy.js';

type SettlementDependencies = {
  matches: MatchRepository;
  states: GameStateStore;
  leaderboard: LeaderboardRepository;
};

export class SettlementService {
  public constructor(private readonly dependencies: SettlementDependencies) {}

  async finish(matchId: string, reason: FinishReason): Promise<SettlementResult> {
    const state = await this.dependencies.states.get(matchId);
    const match = await this.dependencies.matches.findById(matchId);
    if (!state || !match) {
      throw new Error('Match does not exist');
    }

    const result = calculateSettlement(state, reason);
    const applied = await this.dependencies.matches.finishOnce(matchId, result);
    if (applied) {
      for (const [userId, score] of Object.entries(result.scores)) {
        const bonus = result.winnerId === userId ? 3 : 0;
        await this.dependencies.leaderboard.addScore(userId, score + bonus);
      }
      await this.dependencies.states.save(matchId, {
        ...state,
        status: 'FINISHED',
        settlementApplied: true,
      }, 60 * 60);
    }
    return result;
  }
}
