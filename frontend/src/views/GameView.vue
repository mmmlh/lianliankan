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
import { getLeaderboard } from '../api/game-api.js';
import type { LeaderboardEntry, SettlementResult } from '../types/api.js';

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
const gameStatus = computed(() => game.status);
const leaderboard = ref<LeaderboardEntry[]>([]);
const leaderboardError = ref('');
const highlighted = ref<Position[]>([]);
let highlightTimer: number | undefined;

function showMove(move: { first: Position; second: Position }): void {
  highlighted.value = [move.first, move.second];
  if (highlightTimer !== undefined) {
    window.clearTimeout(highlightTimer);
  }
  highlightTimer = window.setTimeout(() => {
    highlighted.value = [];
    highlightTimer = undefined;
  }, 650);
}

function loadLeaderboard(): void {
  leaderboardError.value = '';
  void getLeaderboard()
    .then((entries) => { leaderboard.value = entries; })
    .catch(() => { leaderboardError.value = '排行榜暂时无法加载'; });
}

function connect(): void {
  const client = createGameSocket(props.token);
  socket.value = client;
  let hasConnected = false;
  client.on('connect', () => {
    game.setConnectionState('connected');
    if (hasConnected) {
      client.emit('game:resync', { roomId: props.roomId });
    } else {
      client.emit('room:ready', { roomId: props.roomId });
      hasConnected = true;
    }
  });
  client.on('disconnect', () => game.setConnectionState('disconnected'));
  client.on('game:state', (payload: StatePayload) => {
    game.applyState(payload.state, props.userId);
    if (payload.state.settlement) {
      loadLeaderboard();
    }
  });
  client.on('game:move-accepted', (payload: { move: { first: Position; second: Position; turns: number }; stateSummary: Summary }) => {
    showMove(payload.move);
    game.applySummary(payload.stateSummary, props.userId);
    lastAction.value = `你完成了一次消除，路径 ${payload.move.turns} 转`;
  });
  client.on('game:opponent-move', (payload: { move: { first: Position; second: Position; turns: number }; stateSummary: Summary }) => {
    showMove(payload.move);
    game.applySummary(payload.stateSummary, props.userId);
    lastAction.value = '对手刚刚完成了一次消除';
  });
  client.on('presence:changed', (payload: { playerId: string; status: 'connected' | 'disconnected' }) => {
    game.applyPresence(payload.playerId, payload.status, props.userId);
    if (payload.playerId !== props.userId) {
      lastAction.value = payload.status === 'connected' ? '对手已重新连接' : '对手已断线，等待重连…';
    }
  });
  client.on('game:move-rejected', (payload: ErrorPayload) => game.applyRejected(payload.code, payload.message));
  client.on('game:ended', (payload: { result: SettlementResult }) => {
    game.applyEnded(payload.result, props.userId);
    loadLeaderboard();
  });
}

function select(position: Position): void {
  if (!socket.value || game.connectionState !== 'connected') {
    game.setError('当前未连接到对局服务器');
    return;
  }
  if (game.status !== 'PLAYING') {
    game.setError('对局尚未开始或已经结束');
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
  if (highlightTimer !== undefined) {
    window.clearTimeout(highlightTimer);
  }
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
        <GameBoard
          v-if="game.board"
          :board="game.board"
          :selected="game.selected"
          :disabled="game.status !== 'PLAYING'"
          :highlighted="highlighted"
          @select="select"
        />
        <p v-else class="muted loading-copy">正在加载共享棋盘…</p>
        <p v-if="game.errorMessage" class="error-text">{{ game.errorMessage }}</p>
      </div>
      <OpponentProgress
        :remaining-cells="game.remainingCells"
        :score="game.opponentScore"
        :connected="game.opponentConnected"
      />
    </div>
    <ResultPanel
      v-if="gameStatus === 'FINISHED' || gameStatus === 'ABORTED'"
      :opponent-score="game.opponentScore"
      :own-score="game.ownScore"
      :status="gameStatus"
      :user-id="userId"
      :winner-id="game.result?.winnerId ?? null"
      :leaderboard="leaderboard"
      :leaderboard-error="leaderboardError"
    />
  </section>
</template>
