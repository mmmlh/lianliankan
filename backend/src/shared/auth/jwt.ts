import jwt from 'jsonwebtoken';
import type { TokenPayload } from '../../modules/auth/app/auth-service.js';

export function createTokenSigner(secret: string): (payload: TokenPayload) => string {
  return (payload) => jwt.sign(payload, secret, { expiresIn: '2h' });
}

export function verifyToken(secret: string, token: string): TokenPayload {
  try {
    const payload = jwt.verify(token, secret);
    if (typeof payload !== 'object' || payload === null || typeof payload.sub !== 'string' || typeof payload.displayName !== 'string') {
      throw new Error('Invalid token payload');
    }
    return { sub: payload.sub, displayName: payload.displayName };
  } catch {
    throw new Error('Invalid token');
  }
}
