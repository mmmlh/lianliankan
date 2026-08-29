import type { Board } from '../../game/domain/types.js';
import type { GameStateStore } from '../../game/ports/game-state-store.js';
import type { Match } from '../domain/match.js';
import type { MatchRepository } from '../ports/match-repository.js';
import type { MatchmakingQueue } from '../ports/matchmaking-queue.js';
import type { MatchmakingResultStore } from '../ports/matchmaking-result-store.js';
import type { RoomRepository } from '../../room/ports/room-repository.js';
import type { GameState } from '../../game/domain/game-state.js';
import type { Room } from '../../room/domain/room.js';

export type MatchmakingDependencies = {
  queue: MatchmakingQueue;
  matches: MatchRepository;
  rooms: RoomRepository;
  states: GameStateStore;
  results?: MatchmakingResultStore;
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
      startedAt: now,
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
        [opponentId]: { userId: opponentId, score: 0, connected: true, selected: null },
        [userId]: { userId, score: 0, connected: true, selected: null },
      },
      status: 'READY',
      readyPlayers: [],
      updatedAt: now.toISOString(),
      settlementApplied: false,
    };

    await this.dependencies.matches.create(match);
    await this.dependencies.rooms.create(room);
    await this.dependencies.states.save(matchId, state, 60 * 60);
    if (this.dependencies.results) {
      const result = { roomId, matchId };
      await this.dependencies.results.setForUser(opponentId, result);
      await this.dependencies.results.setForUser(userId, result);
    }
    return { status: 'matched', roomId, matchId };
  }

  async status(userId: string): Promise<MatchmakingResult | { status: 'waiting' }> {
    const result = await this.dependencies.results?.getForUser(userId);
    return result ? { status: 'matched', ...result } : { status: 'waiting' };
  }

  async leave(userId: string): Promise<void> {
    await this.dependencies.queue.leave(userId);
  }
}
