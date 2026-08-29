import { describe, expect, it } from 'vitest';
import { createTokenSigner, verifyToken } from '../../src/shared/auth/jwt.js';

describe('JWT helpers', () => {
  it('signs and verifies the approved user payload', () => {
    const sign = createTokenSigner('local-secret');
    const token = sign({ sub: 'user-1', displayName: 'Player A' });

    expect(verifyToken('local-secret', token)).toMatchObject({
      sub: 'user-1',
      displayName: 'Player A',
    });
  });

  it('rejects a token signed with another secret', () => {
    const token = createTokenSigner('local-secret')({ sub: 'user-1', displayName: 'Player A' });

    expect(() => verifyToken('wrong-secret', token)).toThrowError('Invalid token');
  });
});
