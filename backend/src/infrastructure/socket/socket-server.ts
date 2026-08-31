import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { Position } from '../../modules/game/domain/types.js';
import type { GameSessionService, SelectResult } from '../../modules/game/app/game-session-service.js';
import type { SettlementResult } from '../../modules/settlement/domain/settlement.js';
import type { SettlementService } from '../../modules/settlement/app/settlement-service.js';

export type SocketDependencies = {
  game: Pick<GameSessionService, 'ready' | 'resync' | 'select'>;
  settlement: Pick<SettlementService, 'finish'>;
  verifyToken: (token: unknown) => string;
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

  io.on('connection', (socket) => {
    let userId: string;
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
        await socket.join(payload.roomId);
        const state = await dependencies.game.ready(userId, payload.roomId);
        if (state.status === 'PLAYING') {
          io.to(payload.roomId).emit('game:state', { state });
        } else {
          socket.emit('game:state', { state });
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
          if (event.stateSummary.remainingCells === 0) {
            const settlement: SettlementResult = await dependencies.settlement.finish(result.state.matchId, 'BOARD_CLEARED');
            io.to(payload.roomId).emit('game:ended', { result: settlement });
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
        socket.emit('game:state', { state: await dependencies.game.resync(userId, payload.roomId) });
      } catch (error: unknown) {
        socket.emit('game:move-rejected', errorPayload(error));
      }
    });
  });

  return io;
}
