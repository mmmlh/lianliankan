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
import type { MatchLock } from '../../src/modules/game/ports/match-lock.js';

class Queue implements MatchmakingQueue {
  private waitingUser: string | null = null;
  readonly requeuedUsers: string[] = [];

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

  async requeue(userId: string): Promise<void> {
    this.requeuedUsers.push(userId);
    this.waitingUser = userId;
  }

  async touch(): Promise<void> {}
}

class Matches implements MatchRepository {
  readonly values = new Map<string, Match>();
  readonly playerIds = new Map<string, string[]>();

  async create(match: Match, playerIds: string[] = []): Promise<void> {
    this.values.set(match.id, match);
    this.playerIds.set(match.id, [...playerIds]);
  }

  async delete(matchId: string): Promise<void> {
    this.values.delete(matchId);
    this.playerIds.delete(matchId);
  }

  async findById(matchId: string): Promise<Match | null> {
    return this.values.get(matchId) ?? null;
  }

  async finishOnce(): Promise<boolean> {
    return false;
  }

  async startOnce(): Promise<boolean> {
    return true;
  }
}

class Rooms implements RoomRepository {
  readonly values = new Map<string, Room>();

  public constructor(private readonly failOnCreate = false) {}

  async create(room: Room): Promise<void> {
    if (this.failOnCreate) {
      throw new Error('ROOM_CREATE_FAILED');
    }
    this.values.set(room.id, room);
  }

  async delete(roomId: string): Promise<void> {
    this.values.delete(roomId);
  }

  async findById(roomId: string): Promise<Room | null> {
    return this.values.get(roomId) ?? null;
  }

  async updateStatus(): Promise<void> {}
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
  readonly deletedUsers: string[] = [];

  async setForUser(userId: string, result: MatchmakingResult): Promise<void> {
    this.values.set(userId, result);
  }

  async getForUser(userId: string): Promise<MatchmakingResult | null> {
    return this.values.get(userId) ?? null;
  }

  async deleteForUser(userId: string): Promise<void> {
    this.deletedUsers.push(userId);
    this.values.delete(userId);
  }
}

class JoinLock implements MatchLock {
  readonly lockedUsers: string[] = [];

  async runExclusive<T>(userId: string, action: () => Promise<T>): Promise<T> {
    this.lockedUsers.push(userId);
    return action();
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
    expect(matches.playerIds.get('match-1')).toEqual(['user-1', 'user-2']);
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

  it('does not enqueue a player who already has an active match', async () => {
    const results = new Results();
    const queue = new Queue();
    const service = new MatchmakingService({
      queue,
      matches: new Matches(),
      rooms: new Rooms(),
      states: new States(),
      results,
      createBoard: () => initialBoard,
      nextId: (() => {
        const ids = ['match-3', 'room-3'];
        return () => ids.shift()!;
      })(),
      now: () => new Date(),
    });

    await service.join('user-1');
    await service.join('user-2');
    await expect(service.join('user-1')).resolves.toEqual({ status: 'matched', roomId: 'room-3', matchId: 'match-3' });
    await expect(service.join('user-3')).resolves.toEqual({ status: 'waiting' });
  });

  it('clears a matched result when a player leaves the matchmaking flow', async () => {
    const results = new Results();
    const service = new MatchmakingService({
      queue: new Queue(),
      matches: new Matches(),
      rooms: new Rooms(),
      states: new States(),
      results,
      createBoard: () => initialBoard,
      nextId: (() => {
        const ids = ['match-leave', 'room-leave'];
        return () => ids.shift()!;
      })(),
      now: () => new Date(),
    });

    await service.join('user-1');
    await service.join('user-2');
    await service.leave('user-1');

    await expect(service.status('user-1')).resolves.toEqual({ status: 'waiting' });
    expect(results.deletedUsers).toContain('user-1');
  });

  it('wraps the complete join flow in a user-level lock when configured', async () => {
    const joinLock = new JoinLock();
    const service = new MatchmakingService({
      queue: new Queue(),
      matches: new Matches(),
      rooms: new Rooms(),
      states: new States(),
      joinLock,
      createBoard: () => initialBoard,
      nextId: () => 'unused',
      now: () => new Date(),
    });

    await service.join('user-1');

    expect(joinLock.lockedUsers).toEqual(['user-1']);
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

  it('clears a stale matched result when its room or match no longer exists', async () => {
    const results = new Results();
    results.values.set('user-1', { roomId: 'expired-room', matchId: 'expired-match' });
    const service = new MatchmakingService({
      queue: new Queue(),
      matches: new Matches(),
      rooms: new Rooms(),
      states: new States(),
      results,
      createBoard: () => initialBoard,
      nextId: () => 'unused',
      now: () => new Date(),
    });

    await expect(service.status('user-1')).resolves.toEqual({ status: 'waiting' });
    expect(results.deletedUsers).toEqual(['user-1']);
  });

  it('requeues both players and removes partial resources when room creation fails', async () => {
    const queue = new Queue();
    const matches = new Matches();
    const rooms = new Rooms(true);
    const states = new States();
    const service = new MatchmakingService({
      queue,
      matches,
      rooms,
      states,
      createBoard: () => initialBoard,
      nextId: (() => {
        const ids = ['match-4', 'room-4'];
        return () => ids.shift()!;
      })(),
      now: () => new Date(),
    });

    await service.join('user-1');
    await expect(service.join('user-2')).rejects.toThrow('ROOM_CREATE_FAILED');

    expect(queue.requeuedUsers.sort()).toEqual(['user-1', 'user-2']);
    expect(matches.values.size).toBe(0);
    expect(states.values.size).toBe(0);
  });
});
