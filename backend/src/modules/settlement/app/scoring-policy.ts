import type { GameState } from '../../game/domain/game-state.js';
import type { FinishReason, SettlementResult } from '../domain/settlement.js';

export function calculateSettlement(state: GameState, reason: FinishReason): SettlementResult {
  const players = Object.values(state.players);
  const highestScore = Math.max(...players.map((player) => player.score));
  const leaders = players.filter((player) => player.score === highestScore);
  const connectedPlayers = players.filter((player) => player.connected);
  const winner = reason === 'DISCONNECT_TIMEOUT' && connectedPlayers.length === 1
    ? connectedPlayers[0]
    : leaders.length === 1
      ? leaders[0]
      : null;

  return {
    matchId: state.matchId,
    winnerId: winner?.userId ?? null,
    scores: Object.fromEntries(players.map((player) => [player.userId, player.score])),
    reason,
  };
}
