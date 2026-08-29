import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { Board, GameState, Position } from '../types/game.js';
import type { SettlementResult } from '../types/api.js';

export const useGameStore = defineStore('game', () => {
  const board = ref<Board | null>(null);
  const selected = ref<Position | null>(null);
  const ownScore = ref(0);
  const opponentScore = ref(0);
  const remainingCells = ref(0);
  const result = ref<SettlementResult | null>(null);
  const connectionState = ref<'connected' | 'disconnected'>('disconnected');
  const errorMessage = ref('');

  function applyState(state: GameState, userId: string): void {
    board.value = state.board;
    selected.value = state.players[userId]?.selected ?? null;
    ownScore.value = state.players[userId]?.score ?? 0;
    const opponent = Object.values(state.players).find((player) => player.userId !== userId);
    opponentScore.value = opponent?.score ?? 0;
    remainingCells.value = state.board.cells.flat().filter((cell) => cell !== null).length;
    errorMessage.value = '';
  }

  function select(position: Position): void {
    selected.value = position;
  }

  function setConnectionState(value: 'connected' | 'disconnected'): void {
    connectionState.value = value;
  }

  function setError(message: string): void {
    errorMessage.value = message;
  }

  function applyRejected(_code: string, message: string): void {
    selected.value = null;
    errorMessage.value = message;
  }

  function applyEnded(settlement: SettlementResult, userId?: string): void {
    result.value = settlement;
    if (userId) {
      ownScore.value = settlement.scores[userId] ?? ownScore.value;
      const opponent = Object.entries(settlement.scores).find(([playerId]) => playerId !== userId);
      opponentScore.value = opponent?.[1] ?? opponentScore.value;
    }
  }

  function applySummary(summary: { scores: Record<string, number>; remainingCells: number }, userId: string): void {
    ownScore.value = summary.scores[userId] ?? ownScore.value;
    const opponent = Object.entries(summary.scores).find(([playerId]) => playerId !== userId);
    opponentScore.value = opponent?.[1] ?? opponentScore.value;
    remainingCells.value = summary.remainingCells;
  }

  return {
    board,
    selected,
    ownScore,
    opponentScore,
    remainingCells,
    result,
    connectionState,
    errorMessage,
    applyState,
    select,
    setConnectionState,
    setError,
    applyRejected,
    applyEnded,
    applySummary,
  };
});
