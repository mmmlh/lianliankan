import { applyMove } from '../domain/game-engine.js';
import { hasLegalMove, reshuffleBoard } from '../domain/board-generator.js';
import type { GameState } from '../domain/game-state.js';
import type { Position } from '../domain/types.js';
import type { GameStateStore } from '../ports/game-state-store.js';
import type { RoomRepository } from '../../room/ports/room-repository.js';

type GameSessionDependencies = {
  rooms: RoomRepository;
  states: GameStateStore;
  now: () => Date;
  random?: () => number;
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
        state.status = 'PLAYING';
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
    if (state.status === 'PLAYING' && state.board.cells.some((row) => row.some((cell) => cell !== null)) && !hasLegalMove(state.board)) {
      state.board = reshuffleBoard(state.board, this.dependencies.random);
      state.updatedAt = this.dependencies.now().toISOString();
      await this.dependencies.states.save(state.matchId, state, 60 * 60);
    }
    return state;
  }

  async select(userId: string, roomId: string, position: Position): Promise<SelectResult> {
    const room = await this.dependencies.rooms.findById(roomId);
    if (!room || !room.playerIds.includes(userId)) {
      throw new GameSessionError('GAME_FORBIDDEN', 'User is not a member of this room');
    }
    return this.withMatchLock(room.matchId, async () => {
      const state = await this.dependencies.states.get(room.matchId);
      if (!state || state.roomId !== roomId || state.status !== 'PLAYING') {
        throw new GameSessionError('GAME_NOT_PLAYING', 'Game is not available');
      }

      const player = state.players[userId];
      if (!player || !isPositionValid(state, position) || state.board.cells[position.row][position.column] === null) {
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
      if (state.board.cells.some((row) => row.some((cell) => cell !== null)) && !hasLegalMove(state.board)) {
        state.board = reshuffleBoard(state.board, this.dependencies.random);
      }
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
