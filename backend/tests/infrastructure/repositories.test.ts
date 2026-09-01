import { describe, expect, it } from 'vitest';
import { InMemoryGameStateStore, InMemoryLeaderboardRepository, InMemoryMatchRepository } from '../support/in-memory-repositories.js';
import type { GameState } from '../../src/modules/game/domain/game-state.js';
import type { Match } from '../../src/modules/matchmaking/domain/match.js';
import type { SettlementResult } from '../../src/modules/settlement/domain/settlement.js';

const match: Match = {
  id: 'match-1',
  roomId: 'room-1',
  status: 'PLAYING',
  startedAt: new Date('2026-08-29T00:00:00.000Z'),
  finishedAt: null,
  winnerId: null,
  settlementVersion: 0,
};

const state: GameState = {
  matchId: 'match-1',
  roomId: 'room-1',
  board: { size: 2, cells: [['A', null], [null, 'A']] },
  players: {
    'user-1': { userId: 'user-1', score: 0, connected: true, selected: null },
    'user-2': { userId: 'user-2', score: 0, connected: true, selected: null },
  },
  status: 'PLAYING',
  updatedAt: '2026-08-29T00:00:00.000Z',
  settlementApplied: false,
};

const result: SettlementResult = {
  matchId: 'match-1',
  winnerId: 'user-1',
  scores: { 'user-1': 10, 'user-2': 0 },
  reason: 'BOARD_CLEARED',
};

describe('repository contracts', () => {
  it('round-trips game state and returns an isolated copy', async () => {
    const store = new InMemoryGameStateStore();
    await store.save('match-1', state, 60);
    const loaded = await store.get('match-1');

    expect(loaded).toEqual(state);
    loaded!.players['user-1'].score = 99;
    expect((await store.get('match-1'))!.players['user-1'].score).toBe(0);
  });

  it('finishes a match once', async () => {
    const repository = new InMemoryMatchRepository();
    await repository.create(match, ['user-1', 'user-2']);

    expect(await repository.finishOnce('match-1', result)).toBe(true);
    expect(await repository.finishOnce('match-1', result)).toBe(false);
    expect((await repository.findById('match-1'))!.status).toBe('FINISHED');
  });

  it('orders leaderboard entries by descending score and applies a limit', async () => {
    const leaderboard = new InMemoryLeaderboardRepository();
    await leaderboard.addScore('user-1', 10);
    await leaderboard.addScore('user-2', 30);
    await leaderboard.addScore('user-1', 5);

    expect(await leaderboard.top(1)).toEqual([{ userId: 'user-2', score: 30 }]);
  });
});
