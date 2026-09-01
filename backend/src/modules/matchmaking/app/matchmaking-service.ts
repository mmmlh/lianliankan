import type { Board } from '../../game/domain/types.js';
import type { GameStateStore } from '../../game/ports/game-state-store.js';
import type { Match } from '../domain/match.js';
import type { MatchRepository } from '../ports/match-repository.js';
import type { MatchmakingQueue } from '../ports/matchmaking-queue.js';
import type { MatchmakingResultStore } from '../ports/matchmaking-result-store.js';
import type { RoomRepository } from '../../room/ports/room-repository.js';
import type { GameState } from '../../game/domain/game-state.js';
import type { Room } from '../../room/domain/room.js';
import type { MatchLock } from '../../game/ports/match-lock.js';

export type MatchmakingDependencies = {
  queue: MatchmakingQueue;
  matches: MatchRepository;
  rooms: RoomRepository;
  states: GameStateStore;
  results?: MatchmakingResultStore;
  joinLock?: MatchLock;
  createBoard: () => Board;
  nextId: () => string;
  now: () => Date;
};

export type MatchmakingResult =
  | { status: 'waiting' }
  | { status: 'matched'; roomId: string; matchId: string };

export class MatchmakingService {
  public constructor(private readonly dependencies: MatchmakingDependencies) {}

  async join(userId: string): Promise<MatchmakingResult> {
    if (this.dependencies.joinLock) {
      return this.dependencies.joinLock.runExclusive(userId, () => this.joinUnlocked(userId));
    }
    return this.joinUnlocked(userId);
  }

  private async joinUnlocked(userId: string): Promise<MatchmakingResult> {
    const existingResult = await this.dependencies.results?.getForUser(userId);
    if (existingResult) {
      const currentStatus = await this.status(userId);
      if (currentStatus.status === 'matched') {
        return currentStatus;
      }
    }
    const opponentId = await this.dependencies.queue.join(userId);
    if (!opponentId) {
      return { status: 'waiting' };
    }

    const matchId = this.dependencies.nextId();
    const roomId = this.dependencies.nextId();
    const now = this.dependencies.now();
    const match: Match = {
      id: matchId,
      roomId,
      status: 'READY',
      startedAt: null,
      finishedAt: null,
      winnerId: null,
      settlementVersion: 0,
    };
    const room: Room = {
      id: roomId,
      matchId,
      playerIds: [opponentId, userId],
      status: 'READY',
    };
    const state: GameState = {
      matchId,
      roomId,
      board: this.dependencies.createBoard(),
      players: {
        [opponentId]: { userId: opponentId, score: 0, connected: false, connectionId: null, selected: null },
        [userId]: { userId, score: 0, connected: false, connectionId: null, selected: null },
      },
      status: 'READY',
      readyPlayers: [],
      updatedAt: now.toISOString(),
      settlementApplied: false,
    };

    try {
      await this.dependencies.matches.create(match, [opponentId, userId]);
      await this.dependencies.rooms.create(room);
      await this.dependencies.states.save(matchId, state, 60 * 60);
      if (this.dependencies.results) {
        const result = { roomId, matchId };
        await this.dependencies.results.setForUser(opponentId, result);
        await this.dependencies.results.setForUser(userId, result);
      }
    } catch (error: unknown) {
      await Promise.allSettled([
        this.dependencies.matches.delete(matchId),
        this.dependencies.rooms.delete(roomId),
        this.dependencies.states.delete(matchId),
        this.dependencies.results?.deleteForUser(opponentId),
        this.dependencies.results?.deleteForUser(userId),
        this.dependencies.queue.requeue(opponentId),
        this.dependencies.queue.requeue(userId),
      ]);
      throw error;
    }
    return { status: 'matched', roomId, matchId };
  }

  async status(userId: string): Promise<MatchmakingResult | { status: 'waiting' }> {
    const result = await this.dependencies.results?.getForUser(userId);
    if (result) {
      const [match, room] = await Promise.all([
        this.dependencies.matches.findById(result.matchId),
        this.dependencies.rooms.findById(result.roomId),
      ]);
      if (!match || !room || match.status === 'FINISHED' || match.status === 'ABORTED'
        || room.status === 'FINISHED' || room.status === 'ABORTED') {
        await this.dependencies.results?.deleteForUser(userId);
        await this.dependencies.queue.leave(userId);
        return { status: 'waiting' };
      }
      return { status: 'matched', ...result };
    }
    await this.dependencies.queue.touch(userId);
    return { status: 'waiting' };
  }

  async leave(userId: string): Promise<void> {
    await this.dependencies.queue.leave(userId);
    await this.dependencies.results?.deleteForUser(userId);
  }
}
