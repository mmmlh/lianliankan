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

async function startServer() {
  const states = new InMemoryGameStateStore();
  await states.save('match-1', state, 60);
  const game = new GameSessionService({ rooms: new Rooms(), states, now: () => new Date() });
  const settlementResult: SettlementResult = {
    matchId: 'match-1',
    winnerId: 'user-1',
    scores: { 'user-1': 1, 'user-2': 0 },
    reason: 'BOARD_CLEARED',
  };
  const settlement = {
    calls: 0,
    async finish(): Promise<SettlementResult> {
      settlement.calls += 1;
      return settlementResult;
    },
  };
  httpServer = createServer();
  createSocketServer(httpServer, {
    game,
    settlement,
    verifyToken: (token) => String(token),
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
