import { describe, expect, it } from 'vitest';
import { MatchmakingService } from '../../src/modules/matchmaking/app/matchmaking-service.js';
import type { Board } from '../../src/modules/game/domain/types.js';
import type { GameStateStore } from '../../src/modules/game/ports/game-state-store.js';
import type { Match } from '../../src/modules/matchmaking/domain/match.js';
import type { MatchRepository } from '../../src/modules/matchmaking/ports/match-repository.js';
import type { MatchmakingQueue } from '../../src/modules/matchmaking/ports/matchmaking-queue.js';
import type { MatchmakingResult, MatchmakingResultStore } from '../../src/modules/matchmaking/ports/matchmaking-result-store.js';
import type { Room } from '../../src/modules/room/domain/room.js';
import type { RoomRepository } from '../../src/modules/room/ports/room-repository.js';
import type { GameState } from '../../src/modules/game/domain/game-state.js';

class Queue implements MatchmakingQueue {
  private waitingUser: string | null = null;

  async join(userId: string): Promise<string | null> {
    if (this.waitingUser === null) {
      this.waitingUser = userId;
      return null;
    }
    const matchedUser = this.waitingUser;
    this.waitingUser = null;
    return matchedUser;
  }

  async leave(userId: string): Promise<void> {
    if (this.waitingUser === userId) {
      this.waitingUser = null;
    }
  }
}

class Matches implements MatchRepository {
  readonly values = new Map<string, Match>();

  async create(match: Match): Promise<void> {
    this.values.set(match.id, match);
  }

  async findById(matchId: string): Promise<Match | null> {
    return this.values.get(matchId) ?? null;
  }

  async finishOnce(): Promise<boolean> {
    return false;
  }
}

class Rooms implements RoomRepository {
  readonly values = new Map<string, Room>();

  async create(room: Room): Promise<void> {
    this.values.set(room.id, room);
  }

  async findById(roomId: string): Promise<Room | null> {
    return this.values.get(roomId) ?? null;
  }
}

class States implements GameStateStore {
  readonly values = new Map<string, GameState>();

  async get(matchId: string): Promise<GameState | null> {
    return this.values.get(matchId) ?? null;
  }

  async save(matchId: string, state: GameState): Promise<void> {
    this.values.set(matchId, state);
  }

  async delete(): Promise<void> {}
}

class Results implements MatchmakingResultStore {
  readonly values = new Map<string, MatchmakingResult>();

  async setForUser(userId: string, result: MatchmakingResult): Promise<void> {
    this.values.set(userId, result);
  }

  async getForUser(userId: string): Promise<MatchmakingResult | null> {
    return this.values.get(userId) ?? null;
  }
}

const initialBoard: Board = {
  size: 2,
  cells: [['A', null], [null, 'A']],
};

describe('MatchmakingService', () => {
  it('waits for the first player and creates one shared room for the second', async () => {
    const matches = new Matches();
    const rooms = new Rooms();
    const states = new States();
    const service = new MatchmakingService({
      queue: new Queue(),
      matches,
      rooms,
      states,
      createBoard: () => initialBoard,
      nextId: (() => {
        const ids = ['match-1', 'room-1'];
        return () => ids.shift()!;
      })(),
      now: () => new Date('2026-08-29T00:00:00.000Z'),
    });

    await expect(service.join('user-1')).resolves.toEqual({ status: 'waiting' });
    await expect(service.join('user-2')).resolves.toEqual({
      status: 'matched',
      roomId: 'room-1',
      matchId: 'match-1',
    });

    expect([...rooms.values.values()][0].playerIds).toEqual(['user-1', 'user-2']);
    expect([...states.values.values()][0].board).toEqual(initialBoard);
    expect([...matches.values.values()][0].status).toBe('READY');
  });

  it('stores and exposes the same match result for both players', async () => {
    const results = new Results();
    const service = new MatchmakingService({
      queue: new Queue(),
      matches: new Matches(),
      rooms: new Rooms(),
      states: new States(),
      results,
      createBoard: () => initialBoard,
      nextId: (() => {
        const ids = ['match-2', 'room-2'];
        return () => ids.shift()!;
      })(),
      now: () => new Date(),
    });

    await service.join('user-1');
    await service.join('user-2');

    await expect(service.status('user-1')).resolves.toEqual({ status: 'matched', roomId: 'room-2', matchId: 'match-2' });
    await expect(service.status('user-2')).resolves.toEqual({ status: 'matched', roomId: 'room-2', matchId: 'match-2' });
  });

  it('removes a waiting player from the queue', async () => {
    const queue = new Queue();
    const service = new MatchmakingService({
      queue,
      matches: new Matches(),
      rooms: new Rooms(),
      states: new States(),
      createBoard: () => initialBoard,
      nextId: () => 'unused',
      now: () => new Date(),
    });

    await service.join('user-1');
    await service.leave('user-1');
    await expect(service.join('user-2')).resolves.toEqual({ status: 'waiting' });
  });
});
