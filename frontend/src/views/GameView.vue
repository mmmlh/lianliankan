<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { Socket } from 'socket.io-client';
import GameBoard from '../components/GameBoard.vue';
import ConnectionBanner from '../components/ConnectionBanner.vue';
import OpponentProgress from '../components/OpponentProgress.vue';
import ResultPanel from '../components/ResultPanel.vue';
import { createGameSocket } from '../realtime/socket-client.js';
import { useGameStore } from '../stores/game-store.js';
import type { GameState, Position } from '../types/game.js';
import type { SettlementResult } from '../types/api.js';

const props = defineProps<{
  token: string;
  userId: string;
  roomId: string;
}>();

defineEmits<{
  exit: [];
}>();

type StatePayload = { state: GameState };
type Summary = { scores: Record<string, number>; remainingCells: number };
type ErrorPayload = { code: string; message: string };

const game = useGameStore();
const socket = ref<Socket | null>(null);
const lastAction = ref('等待双方准备…');
const gameStatus = computed(() => game.result ? 'FINISHED' : game.board ? gameStatusFromBoard(game) : 'READY');

function gameStatusFromBoard(store: typeof game): GameState['status'] {
  return store.remainingCells === 0 ? 'FINISHED' : 'PLAYING';
}

function connect(): void {
  const client = createGameSocket(props.token);
  socket.value = client;
  client.on('connect', () => {
    game.setConnectionState('connected');
    client.emit('room:ready', { roomId: props.roomId });
  });
  client.on('disconnect', () => game.setConnectionState('disconnected'));
  client.on('game:state', (payload: StatePayload) => game.applyState(payload.state, props.userId));
  client.on('game:move-accepted', (payload: { move: { turns: number }; stateSummary: Summary }) => {
    game.applySummary(payload.stateSummary, props.userId);
    lastAction.value = `你完成了一次消除，路径 ${payload.move.turns} 转`;
  });
  client.on('game:opponent-move', (payload: { stateSummary: Summary }) => {
    game.applySummary(payload.stateSummary, props.userId);
    lastAction.value = '对手刚刚完成了一次消除';
  });
  client.on('game:move-rejected', (payload: ErrorPayload) => game.applyRejected(payload.code, payload.message));
  client.on('game:ended', (payload: { result: SettlementResult }) => game.applyEnded(payload.result, props.userId));
}

function select(position: Position): void {
  if (!socket.value || game.connectionState !== 'connected') {
    game.setError('当前未连接到对局服务器');
    return;
  }
  game.select(position);
  socket.value.emit('game:select', { roomId: props.roomId, position });
}

function resync(): void {
  socket.value?.emit('game:resync', { roomId: props.roomId });
}

onMounted(connect);
onBeforeUnmount(() => {
  socket.value?.disconnect();
  socket.value = null;
});
</script>

<template>
  <section class="game-layout" data-testid="game-view">
    <ConnectionBanner :state="game.connectionState" />
    <div class="game-heading">
      <div>
        <p class="eyebrow">ROOM {{ roomId.slice(0, 8) }}</p>
        <h2>极速连连看</h2>
      </div>
      <div class="score-card">
        <span>我的得分</span>
        <strong>{{ game.ownScore }}</strong>
      </div>
    </div>
    <div class="game-main">
      <div class="panel board-panel">
        <div class="board-toolbar">
          <span>{{ lastAction }}</span>
          <button class="ghost-button" type="button" @click="resync">同步状态</button>
        </div>
        <GameBoard v-if="game.board" :board="game.board" :selected="game.selected" @select="select" />
        <p v-else class="muted loading-copy">正在加载共享棋盘…</p>
        <p v-if="game.errorMessage" class="error-text">{{ game.errorMessage }}</p>
      </div>
      <OpponentProgress :remaining-cells="game.remainingCells" :score="game.opponentScore" />
    </div>
    <ResultPanel
      v-if="gameStatus === 'FINISHED' || gameStatus === 'ABORTED'"
      :opponent-score="game.opponentScore"
      :own-score="game.ownScore"
      :status="gameStatus"
      :user-id="userId"
      :winner-id="game.result?.winnerId ?? null"
    />
  </section>
</template>
