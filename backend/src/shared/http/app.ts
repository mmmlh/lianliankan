import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { AuthController } from '../../modules/auth/http/auth-controller.js';
import { AuthService } from '../../modules/auth/app/auth-service.js';
import { failure } from './api-response.js';

export type AppDependencies = {
  auth: AuthService;
};

export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  const authController = new AuthController(dependencies.auth);

  app.use(express.json());
  app.get('/health', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });
  app.post('/api/v1/auth/login', (request, response, next) => authController.login(request, response, next));
  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    const message = error instanceof Error ? error.message : 'Internal server error';
    response.status(500).json(failure('INTERNAL_ERROR', message));
  });
  return app;
}
