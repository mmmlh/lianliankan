import { describe, expect, it } from 'vitest';
import { SettlementService } from '../../src/modules/settlement/app/settlement-service.js';
import type { GameState } from '../../src/modules/game/domain/game-state.js';
import { InMemoryGameStateStore, InMemoryLeaderboardRepository, InMemoryMatchRepository } from '../support/in-memory-repositories.js';
import type { RoomRepository } from '../../src/modules/room/ports/room-repository.js';
import type { MatchmakingResultStore } from '../../src/modules/matchmaking/ports/matchmaking-result-store.js';
import type { GameStateStore } from '../../src/modules/game/ports/game-state-store.js';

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
  }, ['user-1', 'user-2']);
  const states = new InMemoryGameStateStore();
  await states.save('match-1', state, 60);
  const leaderboard = new InMemoryLeaderboardRepository();
  const results: MatchmakingResultStore & { deleted: string[] } = {
    deleted: [],
    setForUser: async () => {},
    getForUser: async () => null,
    deleteForUser: async (userId) => { results.deleted.push(userId); },
  };
  const roomStatuses: string[] = [];
  const rooms: RoomRepository = {
    create: async () => {},
    delete: async () => {},
    findById: async () => ({ id: 'room-1', matchId: 'match-1', playerIds: ['user-1', 'user-2'], status: 'PLAYING' }),
    updateStatus: async (_roomId, status) => { roomStatuses.push(status); },
  };
  return {
    service: new SettlementService({ matches, rooms, states, leaderboard, results }),
    results,
    leaderboard,
    states,
    roomStatuses,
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

  it('clears the matchmaking result for both players after settlement', async () => {
    const { service, results } = await createService();

    await service.finish('match-1', 'BOARD_CLEARED');

    expect(results.deleted.sort()).toEqual(['user-1', 'user-2']);
  });

  it('repairs the Redis state and room status when a retry sees an already-finished match', async () => {
    const matches = new InMemoryMatchRepository();
    await matches.create({
      id: 'match-1',
      roomId: 'room-1',
      status: 'PLAYING',
      startedAt: new Date(),
      finishedAt: null,
      winnerId: null,
      settlementVersion: 0,
    }, ['user-1', 'user-2']);
    const storedStates = new InMemoryGameStateStore();
    await storedStates.save('match-1', baseState, 60);
    let failNextSave = true;
    const states: GameStateStore = {
      get: (matchId) => storedStates.get(matchId),
      save: async (matchId, state, ttlSeconds) => {
        if (failNextSave) {
          failNextSave = false;
          throw new Error('REDIS_WRITE_FAILED');
        }
        await storedStates.save(matchId, state, ttlSeconds);
      },
      delete: (matchId) => storedStates.delete(matchId),
    };
    const statusUpdates: string[] = [];
    const rooms: RoomRepository = {
      create: async () => {},
      delete: async () => {},
      findById: async () => ({ id: 'room-1', matchId: 'match-1', playerIds: ['user-1', 'user-2'], status: 'PLAYING' }),
      updateStatus: async (_roomId, status) => { statusUpdates.push(status); },
    };
    const results: MatchmakingResultStore = {
      setForUser: async () => {},
      getForUser: async () => null,
      deleteForUser: async () => {},
    };
    const service = new SettlementService({
      matches,
      rooms,
      states,
      leaderboard: new InMemoryLeaderboardRepository(),
      results,
    });

    await expect(service.finish('match-1', 'BOARD_CLEARED')).rejects.toThrow('REDIS_WRITE_FAILED');
    await expect(service.finish('match-1', 'BOARD_CLEARED')).resolves.toMatchObject({ reason: 'BOARD_CLEARED' });

    await expect(storedStates.get('match-1')).resolves.toMatchObject({ status: 'FINISHED', settlementApplied: true });
    expect(statusUpdates).toEqual(['FINISHED']);
  });

  it('marks a disconnect timeout as aborted across persistent state and room state', async () => {
    const { service, states } = await createService(baseState);

    await service.finish('match-1', 'DISCONNECT_TIMEOUT');

    await expect(states.get('match-1')).resolves.toMatchObject({
      status: 'ABORTED',
      settlement: { reason: 'DISCONNECT_TIMEOUT' },
    });
  });

  it('keeps an aborted room aborted on a duplicate request with a different reason', async () => {
    const { service, roomStatuses } = await createService(baseState);

    await service.finish('match-1', 'DISCONNECT_TIMEOUT');
    await service.finish('match-1', 'BOARD_CLEARED');

    expect(roomStatuses).toEqual(['ABORTED', 'ABORTED']);
  });

  it('replays the original settlement without changing persistent state on conflicting retries', async () => {
    const { service, states } = await createService(baseState);

    await service.finish('match-1', 'BOARD_CLEARED');
    await expect(service.finish('match-1', 'DISCONNECT_TIMEOUT')).resolves.toMatchObject({
      reason: 'BOARD_CLEARED',
    });

    await expect(states.get('match-1')).resolves.toMatchObject({
      status: 'FINISHED',
      settlement: { reason: 'BOARD_CLEARED' },
    });
  });

  it('does not turn an aborted settlement into a finished state on a conflicting retry', async () => {
    const { service, states } = await createService(baseState);

    await service.finish('match-1', 'DISCONNECT_TIMEOUT');
    await expect(service.finish('match-1', 'BOARD_CLEARED')).resolves.toMatchObject({
      reason: 'DISCONNECT_TIMEOUT',
    });

    await expect(states.get('match-1')).resolves.toMatchObject({
      status: 'ABORTED',
      settlement: { reason: 'DISCONNECT_TIMEOUT' },
    });
  });
});
