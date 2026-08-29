import type { NextFunction, Request, Response } from 'express';
import { AuthEmailExistsError, AuthError, AuthService, AuthValidationError } from '../app/auth-service.js';
import { failure, success } from '../../../shared/http/api-response.js';

export class AuthController {
  public constructor(private readonly auth: AuthService) {}

  async login(request: Request, response: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password } = request.body as { email?: unknown; password?: unknown };
      if (typeof email !== 'string' || typeof password !== 'string') {
        response.status(400).json(failure('AUTH_INVALID_REQUEST', 'Email and password are required'));
        return;
      }
      response.status(200).json(success(await this.auth.login(email, password)));
    } catch (error: unknown) {
      if (error instanceof AuthError) {
        response.status(401).json(failure(error.code, error.message));
        return;
      }
      next(error);
    }
  }

  async register(request: Request, response: Response, next: NextFunction): Promise<void> {
    try {
      const { email, password, displayName } = request.body as {
        email?: unknown;
        password?: unknown;
        displayName?: unknown;
      };
      if (typeof email !== 'string' || typeof password !== 'string' || (displayName !== undefined && typeof displayName !== 'string')) {
        response.status(400).json(failure('AUTH_INVALID_REQUEST', 'Email and password are required'));
        return;
      }
      response.status(201).json(success(await this.auth.register(email, password, displayName)));
    } catch (error: unknown) {
      if (error instanceof AuthEmailExistsError) {
        response.status(409).json(failure(error.code, error.message));
        return;
      }
      if (error instanceof AuthValidationError) {
        response.status(400).json(failure(error.code, error.message));
        return;
      }
      next(error);
    }
  }
}
