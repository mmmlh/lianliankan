import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { AuthController } from '../../modules/auth/http/auth-controller.js';
import { AuthService } from '../../modules/auth/app/auth-service.js';
import type { MatchmakingService } from '../../modules/matchmaking/app/matchmaking-service.js';
import type { RoomService } from '../../modules/room/app/room-service.js';
import type { LeaderboardRepository } from '../../modules/settlement/ports/leaderboard-repository.js';
import { createAuthMiddleware, type AuthenticatedRequest } from '../auth/auth-middleware.js';
import type { TokenPayload } from '../../modules/auth/app/auth-service.js';
import { failure, success } from './api-response.js';

export type AppDependencies = {
  auth: AuthService;
  verifyToken?: (token: string) => TokenPayload;
  matchmaking?: Pick<MatchmakingService, 'join' | 'leave' | 'status'>;
  rooms?: Pick<RoomService, 'getState'>;
  leaderboard?: LeaderboardRepository;
  health?: () => Promise<void>;
};

export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  const authController = new AuthController(dependencies.auth);

  app.use((_request, response, next) => {
    response.setHeader('Access-Control-Allow-Origin', 'http://localhost:5173');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (_request.method === 'OPTIONS') {
      response.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json());
  app.get('/health', async (_request, response) => {
    try {
      await dependencies.health?.();
      response.status(200).json({ status: 'ok' });
    } catch {
      response.status(503).json({ status: 'error' });
    }
  });
  app.post('/api/v1/auth/login', (request, response, next) => authController.login(request, response, next));
  app.post('/api/v1/auth/register', (request, response, next) => authController.register(request, response, next));
  if (dependencies.verifyToken && dependencies.matchmaking) {
    const authenticate = createAuthMiddleware(dependencies.verifyToken);
    app.post('/api/v1/matchmaking/join', authenticate, async (request, response, next) => {
      try {
        const userId = (request as AuthenticatedRequest).auth.sub;
        response.status(200).json(success(await dependencies.matchmaking!.join(userId)));
      } catch (error: unknown) {
        next(error);
      }
    });
    app.post('/api/v1/matchmaking/leave', authenticate, async (request, response, next) => {
      try {
        const userId = (request as AuthenticatedRequest).auth.sub;
        await dependencies.matchmaking!.leave(userId);
        response.status(200).json(success({ status: 'left' }));
      } catch (error: unknown) {
        next(error);
      }
    });
    app.get('/api/v1/matchmaking/status', authenticate, async (request, response, next) => {
      try {
        const userId = (request as AuthenticatedRequest).auth.sub;
        response.status(200).json(success(await dependencies.matchmaking!.status(userId)));
      } catch (error: unknown) {
        next(error);
      }
    });
  }
  if (dependencies.verifyToken && dependencies.rooms) {
    const authenticate = createAuthMiddleware(dependencies.verifyToken);
    app.get('/api/v1/rooms/:roomId/state', authenticate, async (request, response, next) => {
      try {
        const userId = (request as AuthenticatedRequest).auth.sub;
        const roomId = request.params.roomId;
        if (typeof roomId !== 'string') {
          response.status(400).json(failure('ROOM_INVALID', 'Room ID is invalid'));
          return;
        }
        const room = await dependencies.rooms!.getState(roomId, userId);
        response.status(200).json(success(room));
      } catch (error: unknown) {
        next(error);
      }
    });
  }
  if (dependencies.leaderboard) {
    app.get('/api/v1/leaderboard', async (request, response, next) => {
      try {
        const rawLimit = Number(request.query.limit ?? 10);
        const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 10;
        response.status(200).json(success(await dependencies.leaderboard!.top(limit)));
      } catch (error: unknown) {
        next(error);
      }
    });
  }
  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof Error && 'code' in error && typeof error.code === 'string') {
      const status = error.code === 'ROOM_FORBIDDEN'
        ? 403
        : error.code === 'AUTH_INVALID_CREDENTIALS'
          ? 401
          : error.code === 'MATCHMAKING_BUSY'
            ? 503
            : 400;
      response.status(status).json(failure(error.code, error.message));
      return;
    }
    const message = error instanceof Error ? error.message : 'Internal server error';
    response.status(500).json(failure('INTERNAL_ERROR', message));
  });
  return app;
}
