import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGameStore } from '../../src/stores/game-store.js';
import type { GameState } from '../../src/types/game.js';

const state: GameState = {
  matchId: 'match-1',
  roomId: 'room-1',
  board: { size: 2, cells: [['A', null], [null, 'A']] },
  players: {
    'user-1': { userId: 'user-1', score: 0, connected: true, selected: null },
    'user-2': { userId: 'user-2', score: 0, connected: true, selected: null },
  },
  status: 'PLAYING',
};

describe('game store', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('tracks a local selection without changing the board', () => {
    const store = useGameStore();
    store.applyState(state, 'user-1');
    store.select({ row: 0, column: 0 });

    expect(store.selected).toEqual({ row: 0, column: 0 });
    expect(store.board).toEqual(state.board);
    expect(store.status).toBe('PLAYING');
  });

  it('keeps the server-provided game status instead of inferring it from the board', () => {
    const store = useGameStore();
    store.applyState({ ...state, status: 'READY' }, 'user-1');

    expect(store.status).toBe('READY');
  });

  it('uses an accepted server state as the source of truth', () => {
    const store = useGameStore();
    store.applyState(state, 'user-1');
    store.applyState({
      ...state,
      board: { size: 2, cells: [[null, null], [null, null]] },
      players: {
        ...state.players,
        'user-1': { ...state.players['user-1'], score: 1 },
      },
    }, 'user-1');

    expect(store.board?.cells.flat().every((cell) => cell === null)).toBe(true);
    expect(store.ownScore).toBe(1);
  });

  it('updates the opponent board and progress from a realtime server state', () => {
    const store = useGameStore();
    store.applyState(state, 'user-2');
    store.applyState({
      ...state,
      board: { size: 2, cells: [['A', null], [null, null]] },
      players: {
        ...state.players,
        'user-1': { ...state.players['user-1'], score: 1 },
      },
    }, 'user-2');

    expect(store.board?.cells).toEqual([['A', null], [null, null]]);
    expect(store.opponentScore).toBe(1);
    expect(store.remainingCells).toBe(1);
    expect(store.opponentConnected).toBe(true);
  });

  it('tracks the opponent presence event', () => {
    const store = useGameStore();
    store.applyState(state, 'user-1');
    store.applyPresence('user-2', 'disconnected', 'user-1');

    expect(store.opponentConnected).toBe(false);
  });

  it('clears a rejected selection and exposes the server error', () => {
    const store = useGameStore();
    store.applyState(state, 'user-1');
    store.select({ row: 0, column: 0 });
    store.applyRejected('GAME_INVALID_MOVE', '这两个格子无法连接');

    expect(store.selected).toBeNull();
    expect(store.errorMessage).toBe('这两个格子无法连接');
  });

  it('updates opponent progress from a server summary without changing the board', () => {
    const store = useGameStore();
    store.applyState(state, 'user-1');
    store.applySummary({ scores: { 'user-1': 0, 'user-2': 2 }, remainingCells: 2 }, 'user-1');

    expect(store.opponentScore).toBe(2);
    expect(store.remainingCells).toBe(2);
    expect(store.board).toEqual(state.board);
  });

  it('stores the server settlement result for the result panel', () => {
    const store = useGameStore();
    store.applyEnded({
      matchId: 'match-1',
      winnerId: 'user-1',
      scores: { 'user-1': 1, 'user-2': 0 },
      reason: 'BOARD_CLEARED',
    });

    expect(store.result).toEqual({
      matchId: 'match-1',
      winnerId: 'user-1',
      scores: { 'user-1': 1, 'user-2': 0 },
      reason: 'BOARD_CLEARED',
    });
    expect(store.status).toBe('FINISHED');
  });

  it('restores a persisted settlement result from the final game state', () => {
    const store = useGameStore();
    const settlement = {
      matchId: 'match-1',
      winnerId: 'user-1',
      scores: { 'user-1': 1, 'user-2': 0 },
      reason: 'BOARD_CLEARED' as const,
    };

    store.applyState({ ...state, status: 'FINISHED', settlement }, 'user-2');

    expect(store.result).toEqual(settlement);
    expect(store.status).toBe('FINISHED');
  });

  it('marks a disconnect timeout settlement as aborted', () => {
    const store = useGameStore();
    store.applyEnded({
      matchId: 'match-1',
      winnerId: 'user-2',
      scores: { 'user-1': 1, 'user-2': 2 },
      reason: 'DISCONNECT_TIMEOUT',
    }, 'user-1');

    expect(store.status).toBe('ABORTED');
  });
});
