import { describe, expect, it } from 'vitest';
import { GameSessionService } from '../../src/modules/game/app/game-session-service.js';
import type { GameState } from '../../src/modules/game/domain/game-state.js';
import type { Position } from '../../src/modules/game/domain/types.js';
import type { GameStateStore } from '../../src/modules/game/ports/game-state-store.js';
import type { Room } from '../../src/modules/room/domain/room.js';
import type { RoomRepository } from '../../src/modules/room/ports/room-repository.js';
import { InMemoryGameStateStore } from '../support/in-memory-repositories.js';
import { hasLegalMove } from '../../src/modules/game/domain/board-generator.js';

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

class Rooms implements RoomRepository {
  private readonly room: Room = {
    id: 'room-1',
    matchId: 'match-1',
    playerIds: ['user-1', 'user-2'],
    status: 'PLAYING',
  };

  async create(): Promise<void> {}

  async findById(roomId: string): Promise<Room | null> {
    return roomId === this.room.id ? this.room : null;
  }
}

function position(row: number, column: number): Position {
  return { row, column };
}

function createService(store: GameStateStore = new InMemoryGameStateStore()): GameSessionService {
  return new GameSessionService({
    rooms: new Rooms(),
    states: store,
    now: () => new Date('2026-08-29T00:01:00.000Z'),
  });
}

describe('GameSessionService.select', () => {
  it('stores the first selection without changing the board', async () => {
    const store = new InMemoryGameStateStore();
    await store.save('match-1', state, 60);

    const result = await createService(store).select('user-1', 'room-1', position(0, 0));

    expect(result.kind).toBe('selection-updated');
    expect(result.state.players['user-1'].selected).toEqual(position(0, 0));
    expect(result.state.board).toEqual(state.board);
  });

  it('removes a legal pair and increments only the acting player score', async () => {
    const store = new InMemoryGameStateStore();
    await store.save('match-1', state, 60);
    const service = createService(store);

    await service.select('user-1', 'room-1', position(0, 0));
    const result = await service.select('user-1', 'room-1', position(1, 1));

    expect(result.kind).toBe('move-accepted');
    expect(result.state.board.cells).toEqual([[null, null], [null, null]]);
    expect(result.state.players['user-1'].score).toBe(1);
    expect(result.state.players['user-2'].score).toBe(0);
  });

  it('clears only the selected pair without changing other positions', async () => {
    const moveState: GameState = {
      ...state,
      board: {
        size: 4,
        cells: [
          ['H', 'D', 'E', 'F'],
          ['C', 'G', 'D', 'A'],
          ['H', 'F', 'E', 'B'],
          ['B', 'A', 'C', 'G'],
        ],
      },
    };
    const store = new InMemoryGameStateStore();
    await store.save('match-1', moveState, 60);
    const service = createService(store);

    await service.select('user-1', 'room-1', position(0, 0));
    const result = await service.select('user-1', 'room-1', position(2, 0));

    expect(result.kind).toBe('move-accepted');
    expect(result.state.board.cells).toEqual([
      [null, 'D', 'E', 'F'],
      ['C', 'G', 'D', 'A'],
      [null, 'F', 'E', 'B'],
      ['B', 'A', 'C', 'G'],
    ]);
    expect(hasLegalMove(result.state.board)).toBe(false);
  });

  it('rejects outsiders and illegal pairs without changing the board', async () => {
    const store = new InMemoryGameStateStore();
    await store.save('match-1', state, 60);
    const service = createService(store);

    await expect(service.select('outsider', 'room-1', position(0, 0))).rejects.toMatchObject({
      code: 'GAME_FORBIDDEN',
    });
    await service.select('user-1', 'room-1', position(0, 0));
    const result = await service.select('user-1', 'room-1', position(0, 1));

    expect(result.kind).toBe('move-rejected');
    expect(result.state.board).toEqual(state.board);
    expect(result.state.players['user-1'].score).toBe(0);
  });
});

describe('GameSessionService.resync', () => {
  it('returns a persisted deadlocked board unchanged', async () => {
    const deadlockedState: GameState = {
      ...state,
      board: {
        size: 6,
        cells: [
          [null, 'L', 'B', 'C', 'R', 'P'],
          ['D', null, null, 'K', 'A', null],
          [null, null, null, null, 'N', 'W'],
          ['R', 'F', null, 'W', 'C', 'B'],
          [null, 'A', 'S', 'N', 'P', 'F'],
          [null, 'S', 'L', 'D', 'K', null],
        ],
      },
    };
    const store = new InMemoryGameStateStore();
    await store.save('match-1', deadlockedState, 60);

    const result = await createService(store).resync('user-1', 'room-1');

    expect(result.board.cells).toEqual(deadlockedState.board.cells);
  });
});

describe('GameSessionService.ready', () => {
  it('starts the game only after both room members are ready', async () => {
    const readyState = { ...state, status: 'READY' as const };
    const store = new InMemoryGameStateStore();
    await store.save('match-1', readyState, 60);
    const service = createService(store);

    await expect(service.ready('user-1', 'room-1')).resolves.toMatchObject({ status: 'READY' });
    await expect(service.ready('user-2', 'room-1')).resolves.toMatchObject({ status: 'PLAYING' });
  });

  it('serializes concurrent ready requests so both players enter the game', async () => {
    const readyState = { ...state, status: 'READY' as const };
    const store = new InMemoryGameStateStore();
    await store.save('match-1', readyState, 60);
    const service = createService(store);

    const results = await Promise.all([
      service.ready('user-1', 'room-1'),
      service.ready('user-2', 'room-1'),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual(['PLAYING', 'READY']);
    await expect(service.resync('user-1', 'room-1')).resolves.toMatchObject({ status: 'PLAYING' });
  });
});
