import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { TokenPayload } from '../../modules/auth/app/auth-service.js';
import { failure } from '../http/api-response.js';

export type AuthenticatedRequest = Request & {
  auth: TokenPayload;
};

export function createAuthMiddleware(
  verify: (token: string) => TokenPayload,
): RequestHandler {
  return (request: Request, response: Response, next: NextFunction) => {
    const header = request.header('Authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) {
      response.status(401).json(failure('AUTH_REQUIRED', 'Authentication is required'));
      return;
    }
    try {
      (request as AuthenticatedRequest).auth = verify(token);
      next();
    } catch {
      response.status(401).json(failure('AUTH_INVALID_TOKEN', 'Authentication token is invalid'));
    }
  };
}
