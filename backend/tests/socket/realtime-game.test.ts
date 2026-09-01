import { createServer, type Server as HttpServer } from 'node:http';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import { GameSessionService } from '../../src/modules/game/app/game-session-service.js';
import { createSocketServer } from '../../src/infrastructure/socket/socket-server.js';
import type { GameState } from '../../src/modules/game/domain/game-state.js';
import type { Room } from '../../src/modules/room/domain/room.js';
import type { RoomRepository } from '../../src/modules/room/ports/room-repository.js';
import { InMemoryGameStateStore } from '../support/in-memory-repositories.js';
import type { SettlementResult } from '../../src/modules/settlement/domain/settlement.js';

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
  private readonly room: Room = { id: 'room-1', matchId: 'match-1', playerIds: ['user-1', 'user-2'], status: 'PLAYING' };

  async create(): Promise<void> {}

  async delete(): Promise<void> {}

  async updateStatus(): Promise<void> {}

  async findById(roomId: string): Promise<Room | null> {
    return roomId === this.room.id ? this.room : null;
  }
}

let httpServer: HttpServer | undefined;
let clients: Socket[] = [];

function event<T>(socket: Socket, name: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${name}`)), 3000);
    socket.once(name, (payload: T) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });
}

async function startServer(disconnectGraceMs?: number, initialState: GameState = state) {
  const states = new InMemoryGameStateStore();
  await states.save('match-1', initialState, 60);
  const game = new GameSessionService({
    rooms: new Rooms(),
    states,
    matches: {
      startOnce: async () => true,
      findById: async () => ({
        id: 'match-1',
        roomId: 'room-1',
        status: 'PLAYING' as const,
        startedAt: new Date(),
        finishedAt: null,
        winnerId: null,
        settlementVersion: 0,
      }),
    },
    now: () => new Date(),
  });
  const settlementResult: SettlementResult = {
    matchId: 'match-1',
    winnerId: 'user-1',
    scores: { 'user-1': 1, 'user-2': 0 },
    reason: 'BOARD_CLEARED',
  };
  const settlement = {
    calls: 0,
    async finish(_matchId: string, reason: SettlementResult['reason']): Promise<SettlementResult> {
      settlement.calls += 1;
      return { ...settlementResult, reason };
    },
  };
  httpServer = createServer();
  createSocketServer(httpServer, {
    game,
    settlement,
    verifyToken: (token) => String(token),
    disconnectGraceMs,
  });
  await new Promise<void>((resolve) => httpServer!.listen(0, resolve));
  const address = httpServer.address();
  if (!address || typeof address === 'string') {
    throw new Error('Test server did not bind to a port');
  }
  return { url: `http://localhost:${address.port}`, settlement };
}

afterEach(async () => {
  clients.forEach((client) => client.close());
  clients = [];
  await new Promise<void>((resolve) => httpServer?.close(() => resolve()) ?? resolve());
  httpServer = undefined;
});

describe('Socket.IO realtime game', () => {
  it('rejects game moves from a member socket that has not joined the room', async () => {
    const { url } = await startServer();
    const first = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    clients = [first];
    await event(first, 'connect');

    const rejected = event<{ code: string }>(first, 'game:move-rejected');
    first.emit('game:select', { roomId: 'room-1', position: { row: 0, column: 0 } });

    await expect(rejected).resolves.toEqual({ code: 'GAME_ROOM_NOT_JOINED', message: 'Socket is not joined to this room' });
  });

  it('sends the same state to both members and broadcasts an accepted move', async () => {
    const { url } = await startServer();
    const first = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    const second = createClient(url, { auth: { token: 'user-2' }, transports: ['websocket'] });
    clients = [first, second];
    await Promise.all([event(first, 'connect'), event(second, 'connect')]);

    const firstState = event<{ state: GameState }>(first, 'game:state');
    const secondState = event<{ state: GameState }>(second, 'game:state');
    first.emit('room:ready', { roomId: 'room-1' });
    second.emit('room:ready', { roomId: 'room-1' });
    const [firstPayload, secondPayload] = await Promise.all([firstState, secondState]);
    expect(firstPayload.state.board).toEqual(secondPayload.state.board);

    const selection = event<{ state: GameState }>(first, 'game:state');
    first.emit('game:select', { roomId: 'room-1', position: { row: 0, column: 0 } });
    await selection;
    const opponentMove = event<{ move: { turns: number } }>(second, 'game:opponent-move');
    const opponentState = event<{ state: GameState }>(second, 'game:state');
    first.emit('game:select', { roomId: 'room-1', position: { row: 1, column: 1 } });
    await expect(opponentMove).resolves.toMatchObject({ move: { turns: 1 } });
    await expect(opponentState).resolves.toMatchObject({
      state: {
        board: { cells: [[null, null], [null, null]] },
        players: {
          'user-1': { score: 1 },
          'user-2': { score: 0 },
        },
      },
    });
  });

  it('restores the latest state after a client reconnects', async () => {
    const { url } = await startServer();
    const first = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    clients = [first];
    await event(first, 'connect');

    const ready = event<{ state: GameState }>(first, 'game:state');
    first.emit('room:ready', { roomId: 'room-1' });
    await ready;
    const selected = event<{ state: GameState }>(first, 'game:state');
    first.emit('game:select', { roomId: 'room-1', position: { row: 0, column: 0 } });
    await selected;
    first.close();

    const reconnected = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    clients.push(reconnected);
    await event(reconnected, 'connect');
    const restored = event<{ state: GameState }>(reconnected, 'game:state');
    reconnected.emit('game:resync', { roomId: 'room-1' });

    await expect(restored).resolves.toMatchObject({
      state: { players: { 'user-1': { selected: { row: 0, column: 0 } } } },
    });
  });

  it('replays the persisted settlement result during resync after a missed ended event', async () => {
    const settlementResult: SettlementResult = {
      matchId: 'match-1',
      winnerId: 'user-1',
      scores: { 'user-1': 1, 'user-2': 0 },
      reason: 'BOARD_CLEARED',
    };
    const { url } = await startServer(undefined, {
      ...state,
      status: 'FINISHED',
      settlement: settlementResult,
    });
    const first = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    clients = [first];
    await event(first, 'connect');

    const restored = event<{ state: GameState }>(first, 'game:state');
    const ended = event<{ result: SettlementResult }>(first, 'game:ended');
    first.emit('game:resync', { roomId: 'room-1' });

    await expect(restored).resolves.toMatchObject({ state: { status: 'FINISHED' } });
    await expect(ended).resolves.toEqual({ result: settlementResult });
  });

  it('does not join an unauthorized socket to the room', async () => {
    const { url } = await startServer();
    const first = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    const second = createClient(url, { auth: { token: 'user-2' }, transports: ['websocket'] });
    const outsider = createClient(url, { auth: { token: 'user-3' }, transports: ['websocket'] });
    clients = [first, second, outsider];
    await Promise.all([event(first, 'connect'), event(second, 'connect'), event(outsider, 'connect')]);

    const rejected = event<{ code: string }>(outsider, 'game:move-rejected');
    outsider.emit('room:ready', { roomId: 'room-1' });
    await expect(rejected).resolves.toMatchObject({ code: 'GAME_FORBIDDEN' });

    const firstState = event<{ state: GameState }>(first, 'game:state');
    const secondState = event<{ state: GameState }>(second, 'game:state');
    first.emit('room:ready', { roomId: 'room-1' });
    second.emit('room:ready', { roomId: 'room-1' });
    await Promise.all([firstState, secondState]);

    const leakedState = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), 100);
      outsider.once('game:state', () => {
        clearTimeout(timer);
        resolve(true);
      });
    });
    const firstSelection = event<{ state: GameState }>(first, 'game:state');
    first.emit('game:select', { roomId: 'room-1', position: { row: 0, column: 0 } });
    await firstSelection;
    const secondSelection = event<{ state: GameState }>(first, 'game:state');
    first.emit('game:select', { roomId: 'room-1', position: { row: 1, column: 1 } });
    await secondSelection;

    await expect(leakedState).resolves.toBe(false);
  });

  it('notifies the opponent when a room member disconnects', async () => {
    const { url } = await startServer();
    const first = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    const second = createClient(url, { auth: { token: 'user-2' }, transports: ['websocket'] });
    clients = [first, second];
    await Promise.all([event(first, 'connect'), event(second, 'connect')]);

    const firstState = event<{ state: GameState }>(first, 'game:state');
    const secondState = event<{ state: GameState }>(second, 'game:state');
    first.emit('room:ready', { roomId: 'room-1' });
    second.emit('room:ready', { roomId: 'room-1' });
    await Promise.all([firstState, secondState]);

    const presence = event<{ playerId: string; status: string }>(second, 'presence:changed');
    first.close();

    await expect(presence).resolves.toEqual({ playerId: 'user-1', status: 'disconnected' });
  });

  it('settles the game after the disconnect grace period expires', async () => {
    const { url, settlement } = await startServer(20);
    const first = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    const second = createClient(url, { auth: { token: 'user-2' }, transports: ['websocket'] });
    clients = [first, second];
    await Promise.all([event(first, 'connect'), event(second, 'connect')]);

    const firstState = event<{ state: GameState }>(first, 'game:state');
    const secondState = event<{ state: GameState }>(second, 'game:state');
    first.emit('room:ready', { roomId: 'room-1' });
    second.emit('room:ready', { roomId: 'room-1' });
    await Promise.all([firstState, secondState]);

    const ended = event<{ result: SettlementResult }>(second, 'game:ended');
    first.close();

    await expect(ended).resolves.toMatchObject({ result: { reason: 'DISCONNECT_TIMEOUT' } });
    expect(settlement.calls).toBe(1);
  });

  it('settles a non-empty board when no legal move remains', async () => {
    const deadlockedState: GameState = {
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
    const { url } = await startServer(undefined, deadlockedState);
    const first = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    const second = createClient(url, { auth: { token: 'user-2' }, transports: ['websocket'] });
    clients = [first, second];
    await Promise.all([event(first, 'connect'), event(second, 'connect')]);

    const firstState = event<{ state: GameState }>(first, 'game:state');
    const secondState = event<{ state: GameState }>(second, 'game:state');
    first.emit('room:ready', { roomId: 'room-1' });
    second.emit('room:ready', { roomId: 'room-1' });
    await Promise.all([firstState, secondState]);

    const firstSelection = event<{ state: GameState }>(first, 'game:state');
    first.emit('game:select', { roomId: 'room-1', position: { row: 0, column: 0 } });
    await firstSelection;
    const ended = event<{ result: SettlementResult }>(first, 'game:ended');
    first.emit('game:select', { roomId: 'room-1', position: { row: 2, column: 0 } });

    await expect(ended).resolves.toMatchObject({ result: { reason: 'NO_MOVES' } });
  });

  it('settles a cleared board once and broadcasts the result to both players', async () => {
    const { url, settlement } = await startServer();
    const first = createClient(url, { auth: { token: 'user-1' }, transports: ['websocket'] });
    const second = createClient(url, { auth: { token: 'user-2' }, transports: ['websocket'] });
    clients = [first, second];
    await Promise.all([event(first, 'connect'), event(second, 'connect')]);

    const firstState = event<{ state: GameState }>(first, 'game:state');
    const secondState = event<{ state: GameState }>(second, 'game:state');
    first.emit('room:ready', { roomId: 'room-1' });
    second.emit('room:ready', { roomId: 'room-1' });
    await Promise.all([firstState, secondState]);

    const firstSelection = event<{ state: GameState }>(first, 'game:state');
    first.emit('game:select', { roomId: 'room-1', position: { row: 0, column: 0 } });
    await firstSelection;
    const firstEnded = event<{ result: SettlementResult }>(first, 'game:ended');
    const secondEnded = event<{ result: SettlementResult }>(second, 'game:ended');
    first.emit('game:select', { roomId: 'room-1', position: { row: 1, column: 1 } });

    const [firstResult, secondResult] = await Promise.all([firstEnded, secondEnded]);
    expect(firstResult.result).toEqual(secondResult.result);
    expect(firstResult.result.winnerId).toBe('user-1');
    expect(settlement.calls).toBe(1);
  });
});
