import { request } from './http-client.js';
import type { LoginResult } from '../types/api.js';

export function login(email: string, password: string): Promise<LoginResult> {
  return request<LoginResult>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}
