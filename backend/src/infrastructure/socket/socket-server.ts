import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { Position } from '../../modules/game/domain/types.js';
import type { GameSessionService, SelectResult } from '../../modules/game/app/game-session-service.js';
import type { SettlementResult } from '../../modules/settlement/domain/settlement.js';
import { hasLegalMove } from '../../modules/game/domain/board-generator.js';
import type { SettlementService } from '../../modules/settlement/app/settlement-service.js';

export type SocketDependencies = {
  game: Pick<GameSessionService, 'ready' | 'resync' | 'setConnection' | 'select'>;
  settlement: Pick<SettlementService, 'finish'>;
  verifyToken: (token: unknown) => string;
  disconnectGraceMs?: number;
};

function stateSummary(result: SelectResult) {
  return {
    scores: Object.fromEntries(Object.values(result.state.players).map((player) => [player.userId, player.score])),
    remainingCells: result.state.board.cells.flat().filter((cell) => cell !== null).length,
  };
}

function errorPayload(error: unknown): { code: string; message: string } {
  if (error instanceof Error && 'code' in error && typeof error.code === 'string') {
    return { code: error.code, message: error.message };
  }
  return { code: 'GAME_INTERNAL_ERROR', message: 'Unable to process game event' };
}

export function createSocketServer(httpServer: HttpServer, dependencies: SocketDependencies): Server {
  const io = new Server(httpServer, { cors: { origin: true } });
  const disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const endedMatches = new Set<string>();
  const disconnectGraceMs = dependencies.disconnectGraceMs ?? 30_000;

  function timerKey(userId: string, roomId: string): string {
    return `${roomId}:${userId}`;
  }

  function clearDisconnectTimer(userId: string, roomId: string): void {
    const key = timerKey(userId, roomId);
    const timer = disconnectTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      disconnectTimers.delete(key);
    }
  }

  function scheduleDisconnectTimeout(userId: string, roomId: string): void {
    clearDisconnectTimer(userId, roomId);
    const key = timerKey(userId, roomId);
    const timer = setTimeout(() => {
      disconnectTimers.delete(key);
      void (async () => {
        try {
          const state = await dependencies.game.resync(userId, roomId);
          if (state.status !== 'PLAYING' || state.players[userId]?.connected !== false) {
            return;
          }
          await finishAndBroadcast(roomId, state.matchId, 'DISCONNECT_TIMEOUT');
        } catch {
          // The next reconnect or request can still resync the preserved state.
        }
      })();
    }, disconnectGraceMs);
    timer.unref?.();
    disconnectTimers.set(key, timer);
  }

  async function finishAndBroadcast(
    roomId: string,
    matchId: string,
    reason: SettlementResult['reason'],
  ): Promise<void> {
    if (endedMatches.has(matchId)) {
      return;
    }
    const result = await dependencies.settlement.finish(matchId, reason);
    if (endedMatches.has(matchId)) {
      return;
    }
    endedMatches.add(matchId);
    io.to(roomId).emit('game:ended', { result });
  }

  io.on('connection', (socket) => {
    let userId: string;
    let joinedRoomId: string | undefined;
    try {
      userId = dependencies.verifyToken(socket.handshake.auth?.token);
    } catch {
      socket.disconnect(true);
      return;
    }

    socket.on('room:ready', async (payload: { roomId?: unknown }) => {
      if (typeof payload?.roomId !== 'string') {
        socket.emit('game:move-rejected', { code: 'ROOM_INVALID', message: 'Room ID is required' });
        return;
      }
      try {
        await dependencies.game.ready(userId, payload.roomId);
        clearDisconnectTimer(userId, payload.roomId);
        const connectedState = await dependencies.game.setConnection(userId, payload.roomId, true, socket.id);
        await socket.join(payload.roomId);
        joinedRoomId = payload.roomId;
        io.to(payload.roomId).emit('presence:changed', { playerId: userId, status: 'connected' });
        if (connectedState.status === 'PLAYING') {
          io.to(payload.roomId).emit('game:state', { state: connectedState });
        } else {
          socket.emit('game:state', { state: connectedState });
        }
      } catch (error: unknown) {
        socket.emit('game:move-rejected', errorPayload(error));
      }
    });

    socket.on('game:select', async (payload: { roomId?: unknown; position?: unknown }) => {
      if (typeof payload?.roomId !== 'string' || !payload.position || typeof payload.position !== 'object') {
        socket.emit('game:move-rejected', { code: 'GAME_INVALID_REQUEST', message: 'Room and position are required' });
        return;
      }
      try {
        if (joinedRoomId !== payload.roomId) {
          socket.emit('game:move-rejected', {
            code: 'GAME_ROOM_NOT_JOINED',
            message: 'Socket is not joined to this room',
          });
          return;
        }
        const result = await dependencies.game.select(userId, payload.roomId, payload.position as Position);
        if (result.kind === 'selection-updated') {
          socket.emit('game:state', { state: result.state });
          return;
        }
        if (result.kind === 'move-accepted') {
          const event = { move: result.move, stateSummary: stateSummary(result) };
          socket.emit('game:move-accepted', event);
          io.to(payload.roomId).emit('game:state', { state: result.state });
          socket.to(payload.roomId).emit('game:opponent-move', event);
          const finishReason = event.stateSummary.remainingCells === 0
            ? 'BOARD_CLEARED'
            : !hasLegalMove(result.state.board)
              ? 'NO_MOVES'
              : null;
          if (finishReason) {
            await finishAndBroadcast(payload.roomId, result.state.matchId, finishReason);
          }
          return;
        }
        socket.emit('game:move-rejected', { code: result.code, message: result.message });
      } catch (error: unknown) {
        socket.emit('game:move-rejected', errorPayload(error));
      }
    });

    socket.on('game:resync', async (payload: { roomId?: unknown }) => {
      if (typeof payload?.roomId !== 'string') {
        socket.emit('game:move-rejected', { code: 'ROOM_INVALID', message: 'Room ID is required' });
        return;
      }
      try {
        const state = await dependencies.game.resync(userId, payload.roomId);
        clearDisconnectTimer(userId, payload.roomId);
        const connectedState = await dependencies.game.setConnection(userId, payload.roomId, true, socket.id);
        await socket.join(payload.roomId);
        joinedRoomId = payload.roomId;
        io.to(payload.roomId).emit('presence:changed', { playerId: userId, status: 'connected' });
        socket.emit('game:state', { state: connectedState });
        if (connectedState.settlement) {
          socket.emit('game:ended', { result: connectedState.settlement });
        }
      } catch (error: unknown) {
        socket.emit('game:move-rejected', errorPayload(error));
      }
    });

    socket.on('disconnect', () => {
      const roomId = joinedRoomId;
      if (!roomId) {
        return;
      }
      void dependencies.game.setConnection(userId, roomId, false, socket.id)
        .then((state) => {
          if (state.players[userId]?.connected !== false) {
            return;
          }
          io.to(roomId).emit('presence:changed', { playerId: userId, status: 'disconnected' });
          scheduleDisconnectTimeout(userId, roomId);
        })
        .catch(() => undefined);
    });
  });

  return io;
}
