import type { ApiResponse } from '../types/api.js';

const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

export class ApiError extends Error {
  public constructor(public readonly code: string, message: string, public readonly status: number) {
    super(message);
  }
}

export async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  const payload = await response.json() as ApiResponse<T>;
  if (!response.ok || payload.error || payload.data === null) {
    throw new ApiError(payload.error?.code ?? 'HTTP_ERROR', payload.error?.message ?? 'Request failed', response.status);
  }
  return payload.data;
}
