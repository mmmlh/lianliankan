import { describe, expect, it } from 'vitest';
import { SettlementService } from '../../src/modules/settlement/app/settlement-service.js';
import type { GameState } from '../../src/modules/game/domain/game-state.js';
import { InMemoryGameStateStore, InMemoryLeaderboardRepository, InMemoryMatchRepository } from '../support/in-memory-repositories.js';

const baseState: GameState = {
  matchId: 'match-1',
  roomId: 'room-1',
  board: { size: 2, cells: [['A', null], [null, 'A']] },
  players: {
    'user-1': { userId: 'user-1', score: 1, connected: true, selected: null },
    'user-2': { userId: 'user-2', score: 0, connected: true, selected: null },
  },
  status: 'PLAYING',
  updatedAt: '2026-08-29T00:00:00.000Z',
  settlementApplied: false,
};

async function createService(state: GameState = baseState) {
  const matches = new InMemoryMatchRepository();
  await matches.create({
    id: 'match-1',
    roomId: 'room-1',
    status: 'PLAYING',
    startedAt: new Date(),
    finishedAt: null,
    winnerId: null,
    settlementVersion: 0,
  });
  const states = new InMemoryGameStateStore();
  await states.save('match-1', state, 60);
  const leaderboard = new InMemoryLeaderboardRepository();
  return {
    service: new SettlementService({ matches, states, leaderboard }),
    leaderboard,
  };
}

describe('SettlementService.finish', () => {
  it('awards the player with the higher score when the board is cleared', async () => {
    const clearedState = { ...baseState, board: { size: 2, cells: [[null, null], [null, null]] } };
    const { service } = await createService(clearedState);

    await expect(service.finish('match-1', 'BOARD_CLEARED')).resolves.toMatchObject({
      winnerId: 'user-1',
      scores: { 'user-1': 1, 'user-2': 0 },
    });
  });

  it('returns a draw when no moves remain and scores are equal', async () => {
    const state = {
      ...baseState,
      players: {
        'user-1': { ...baseState.players['user-1'], score: 2 },
        'user-2': { ...baseState.players['user-2'], score: 2 },
      },
    };
    const { service } = await createService(state);

    await expect(service.finish('match-1', 'NO_MOVES')).resolves.toMatchObject({ winnerId: null });
  });

  it('updates the leaderboard only on the first settlement', async () => {
    const { service, leaderboard } = await createService();

    await service.finish('match-1', 'NO_MOVES');
    await service.finish('match-1', 'NO_MOVES');

    await expect(leaderboard.top(2)).resolves.toEqual([
      { userId: 'user-1', score: 4 },
      { userId: 'user-2', score: 0 },
    ]);
  });
});
