import { request } from './http-client.js';
import type { MatchResult, RoomState } from '../types/api.js';

export function joinMatch(token: string): Promise<MatchResult> {
  return request<MatchResult>('/matchmaking/join', { method: 'POST' }, token);
}

export function getMatchStatus(token: string): Promise<MatchResult> {
  return request<MatchResult>('/matchmaking/status', {}, token);
}

export function leaveMatch(token: string): Promise<{ status: string }> {
  return request<{ status: string }>('/matchmaking/leave', { method: 'POST' }, token);
}

export function getRoomState(token: string, roomId: string): Promise<RoomState> {
  return request<RoomState>(`/rooms/${roomId}/state`, {}, token);
}

export function getLeaderboard(): Promise<Array<{ userId: string; score: number }>> {
  return request<Array<{ userId: string; score: number }>>('/leaderboard');
}
