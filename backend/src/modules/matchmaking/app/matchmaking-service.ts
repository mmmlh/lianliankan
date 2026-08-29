import type { Board } from '../../game/domain/types.js';
import type { GameStateStore } from '../../game/ports/game-state-store.js';
import type { Match } from '../domain/match.js';
import type { MatchRepository } from '../ports/match-repository.js';
import type { MatchmakingQueue } from '../ports/matchmaking-queue.js';
import type { RoomRepository } from '../../room/ports/room-repository.js';
import type { GameState } from '../../game/domain/game-state.js';
import type { Room } from '../../room/domain/room.js';

export type MatchmakingDependencies = {
  queue: MatchmakingQueue;
  matches: MatchRepository;
  rooms: RoomRepository;
  states: GameStateStore;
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
      updatedAt: now.toISOString(),
      settlementApplied: false,
    };

    await this.dependencies.matches.create(match);
    await this.dependencies.rooms.create(room);
    await this.dependencies.states.save(matchId, state, 60 * 60);
    return { status: 'matched', roomId, matchId };
  }

  async leave(userId: string): Promise<void> {
    await this.dependencies.queue.leave(userId);
  }
}
