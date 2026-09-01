import type { GameStateStore } from '../../game/ports/game-state-store.js';
import type { MatchRepository } from '../../matchmaking/ports/match-repository.js';
import type { FinishReason, SettlementResult } from '../domain/settlement.js';
import type { LeaderboardRepository } from '../ports/leaderboard-repository.js';
import type { RoomRepository } from '../../room/ports/room-repository.js';
import type { MatchmakingResultStore } from '../../matchmaking/ports/matchmaking-result-store.js';
import { calculateSettlement } from './scoring-policy.js';

type SettlementDependencies = {
  matches: MatchRepository;
  rooms: RoomRepository;
  states: GameStateStore;
  leaderboard: LeaderboardRepository;
  results: Pick<MatchmakingResultStore, 'deleteForUser'>;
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
    const shouldFinalize = applied || match.status === 'FINISHED' || match.status === 'ABORTED';
    const finalStatus = match.status === 'ABORTED' || reason === 'DISCONNECT_TIMEOUT' ? 'ABORTED' : 'FINISHED';
    if (shouldFinalize) {
      for (const [userId, score] of Object.entries(result.scores)) {
        const bonus = result.winnerId === userId ? 3 : 0;
        await this.dependencies.leaderboard.addScoreOnce(matchId, userId, score + bonus);
      }
    }
    if (shouldFinalize) {
      await this.dependencies.states.save(matchId, {
        ...state,
        status: finalStatus,
        settlementApplied: true,
        settlement: result,
      }, 60 * 60);
      await this.dependencies.rooms.updateStatus(
        state.roomId,
        finalStatus,
      );
    }
    if (shouldFinalize) {
      await Promise.all(Object.keys(state.players).map((userId) => this.dependencies.results.deleteForUser(userId)));
    }
    return result;
  }
}
