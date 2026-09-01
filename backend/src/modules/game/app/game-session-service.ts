import { applyMove } from '../domain/game-engine.js';
import type { GameState } from '../domain/game-state.js';
import type { Position } from '../domain/types.js';
import type { GameStateStore } from '../ports/game-state-store.js';
import type { RoomRepository } from '../../room/ports/room-repository.js';
import type { MatchRepository } from '../../matchmaking/ports/match-repository.js';
import type { MatchLock } from '../ports/match-lock.js';

type GameSessionDependencies = {
  rooms: RoomRepository;
  states: GameStateStore;
  matches: Pick<MatchRepository, 'findById' | 'startOnce'>;
  lock?: MatchLock;
  now: () => Date;
};

type SelectionUpdated = {
  kind: 'selection-updated';
  state: GameState;
};

type MoveAccepted = {
  kind: 'move-accepted';
  state: GameState;
  move: { first: Position; second: Position; turns: number };
};

type MoveRejected = {
  kind: 'move-rejected';
  state: GameState;
  code: string;
  message: string;
};

export type SelectResult = SelectionUpdated | MoveAccepted | MoveRejected;

export class GameSessionError extends Error {
  public constructor(public readonly code: string, message: string) {
    super(message);
  }
}

function isPositionValid(state: GameState, position: Position): boolean {
  return Number.isInteger(position.row)
    && Number.isInteger(position.column)
    && position.row >= 0
    && position.row < state.board.size
    && position.column >= 0
    && position.column < state.board.size;
}

function isSamePosition(first: Position, second: Position): boolean {
  return first.row === second.row && first.column === second.column;
}

export class GameSessionService {
  private readonly locks = new Map<string, Promise<void>>();

  public constructor(private readonly dependencies: GameSessionDependencies) {}

  private async withMatchLock<T>(matchId: string, action: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(matchId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(matchId, current);
    await previous;
    try {
      if (this.dependencies.lock) {
        return await this.dependencies.lock.runExclusive(matchId, action);
      }
      return await action();
    } finally {
      release();
      if (this.locks.get(matchId) === current) {
        this.locks.delete(matchId);
      }
    }
  }

  async ready(userId: string, roomId: string): Promise<GameState> {
    const room = await this.dependencies.rooms.findById(roomId);
    if (!room || !room.playerIds.includes(userId)) {
      throw new GameSessionError('GAME_FORBIDDEN', 'User is not a member of this room');
    }
    return this.withMatchLock(room.matchId, async () => {
      const state = await this.dependencies.states.get(room.matchId);
      if (!state || state.roomId !== roomId || state.status === 'FINISHED' || state.status === 'ABORTED') {
        throw new GameSessionError('GAME_NOT_READY', 'Game cannot be readied');
      }
      const readyPlayers = state.readyPlayers ?? [];
      if (!readyPlayers.includes(userId)) {
        readyPlayers.push(userId);
      }
      state.readyPlayers = readyPlayers;
      if (room.playerIds.every((playerId) => readyPlayers.includes(playerId))) {
        if (state.status === 'READY') {
          const started = await this.dependencies.matches.startOnce(room.matchId, this.dependencies.now());
          if (!started) {
            const match = await this.dependencies.matches.findById(room.matchId);
            if (!match || match.status !== 'PLAYING') {
              throw new GameSessionError('GAME_START_FAILED', 'Unable to start the game');
            }
          }
        }
        state.status = 'PLAYING';
        await this.dependencies.rooms.updateStatus(roomId, 'PLAYING');
      }
      state.updatedAt = this.dependencies.now().toISOString();
      await this.dependencies.states.save(state.matchId, state, 60 * 60);
      return state;
    });
  }

  async resync(userId: string, roomId: string): Promise<GameState> {
    const room = await this.dependencies.rooms.findById(roomId);
    if (!room || !room.playerIds.includes(userId)) {
      throw new GameSessionError('GAME_FORBIDDEN', 'User is not a member of this room');
    }
    const state = await this.dependencies.states.get(room.matchId);
    if (!state || state.roomId !== roomId) {
      throw new GameSessionError('GAME_NOT_FOUND', 'Game state does not exist');
    }
    return state;
  }

  async setConnection(userId: string, roomId: string, connected: boolean, connectionId?: string): Promise<GameState> {
    const room = await this.dependencies.rooms.findById(roomId);
    if (!room || !room.playerIds.includes(userId)) {
      throw new GameSessionError('GAME_FORBIDDEN', 'User is not a member of this room');
    }
    return this.withMatchLock(room.matchId, async () => {
      const state = await this.dependencies.states.get(room.matchId);
      const player = state?.players[userId];
      if (!state || state.roomId !== roomId || !player) {
        throw new GameSessionError('GAME_NOT_FOUND', 'Game state does not exist');
      }
      if (!connected && connectionId && player.connectionId && player.connectionId !== connectionId) {
        return state;
      }
      player.connected = connected;
      player.connectionId = connected ? connectionId ?? null : null;
      state.updatedAt = this.dependencies.now().toISOString();
      await this.dependencies.states.save(state.matchId, state, 60 * 60);
      return state;
    });
  }

  async select(userId: string, roomId: string, position: Position): Promise<SelectResult> {
    const room = await this.dependencies.rooms.findById(roomId);
    if (!room || !room.playerIds.includes(userId)) {
      throw new GameSessionError('GAME_FORBIDDEN', 'User is not a member of this room');
    }
    return this.withMatchLock(room.matchId, async () => {
      const match = await this.dependencies.matches.findById(room.matchId);
      if (!match || match.status !== 'PLAYING') {
        throw new GameSessionError('GAME_NOT_PLAYING', 'Game is not available');
      }
      const state = await this.dependencies.states.get(room.matchId);
      if (!state || state.roomId !== roomId || state.status !== 'PLAYING') {
        throw new GameSessionError('GAME_NOT_PLAYING', 'Game is not available');
      }

      const player = state.players[userId];
      if (!player || !isPositionValid(state, position) || state.board.cells[position.row][position.column] === null) {
        if (player?.selected !== null) {
          player.selected = null;
          state.updatedAt = this.dependencies.now().toISOString();
          await this.dependencies.states.save(state.matchId, state, 60 * 60);
        }
        return {
          kind: 'move-rejected',
          state,
          code: 'GAME_INVALID_POSITION',
          message: 'Position is not available',
        };
      }

      if (player.selected === null) {
        player.selected = position;
        state.updatedAt = this.dependencies.now().toISOString();
        await this.dependencies.states.save(state.matchId, state, 60 * 60);
        return { kind: 'selection-updated', state };
      }

      const first = player.selected;
      player.selected = null;
      const move = isSamePosition(first, position) ? null : applyMove(state.board, first, position);
      if (!move) {
        state.updatedAt = this.dependencies.now().toISOString();
        await this.dependencies.states.save(state.matchId, state, 60 * 60);
        return {
          kind: 'move-rejected',
          state,
          code: 'GAME_INVALID_MOVE',
          message: 'Selected cells cannot be connected with at most two turns',
        };
      }

      state.board = move.board;
      player.score += 1;
      state.updatedAt = this.dependencies.now().toISOString();
      await this.dependencies.states.save(state.matchId, state, 60 * 60);
      return {
        kind: 'move-accepted',
        state,
        move: { first, second: position, turns: move.turns },
      };
    });
  }
}
