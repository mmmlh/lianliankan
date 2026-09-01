import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getMatchStatus, joinMatch, leaveMatch } from '../api/game-api.js';
import type { MatchResult } from '../types/api.js';

export const useMatchStore = defineStore('match', () => {
  const status = ref<'idle' | 'waiting' | 'matched'>('idle');
  const roomId = ref('');
  const matchId = ref('');
  const errorMessage = ref('');
  let pollTimer: number | undefined;

  function stopPolling(): void {
    if (pollTimer !== undefined) {
      window.clearInterval(pollTimer);
      pollTimer = undefined;
    }
  }

  function applyResult(result: MatchResult): void {
    status.value = result.status;
    if (result.status === 'matched') {
      roomId.value = result.roomId;
      matchId.value = result.matchId;
      stopPolling();
    }
  }

  function startPolling(token: string): void {
    stopPolling();
    pollTimer = window.setInterval(async () => {
      try {
        applyResult(await getMatchStatus(token));
      } catch (error: unknown) {
        errorMessage.value = error instanceof Error ? error.message : 'Matchmaking status failed';
      }
    }, 1000);
  }

  async function join(token: string): Promise<void> {
    stopPolling();
    errorMessage.value = '';
    try {
      const result = await joinMatch(token);
      applyResult(result);
      if (result.status === 'waiting') {
        startPolling(token);
      }
    } catch (error: unknown) {
      errorMessage.value = error instanceof Error ? error.message : 'Matchmaking failed';
    }
  }

  async function restore(token: string): Promise<void> {
    stopPolling();
    errorMessage.value = '';
    try {
      const result = await getMatchStatus(token);
      if (result.status === 'matched') {
        applyResult(result);
      } else {
        status.value = 'idle';
        roomId.value = '';
        matchId.value = '';
      }
    } catch (error: unknown) {
      errorMessage.value = error instanceof Error ? error.message : 'Matchmaking status failed';
    }
  }

  async function leave(token: string): Promise<void> {
    stopPolling();
    await leaveMatch(token);
    status.value = 'idle';
    roomId.value = '';
    matchId.value = '';
  }

  return { status, roomId, matchId, errorMessage, join, restore, leave, applyResult };
});
