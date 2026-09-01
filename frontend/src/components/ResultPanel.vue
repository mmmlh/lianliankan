<script setup lang="ts">
import type { LeaderboardEntry } from '../types/api.js';

defineProps<{
  status: 'FINISHED' | 'ABORTED';
  ownScore: number;
  opponentScore: number;
  winnerId: string | null;
  userId: string;
  leaderboard: LeaderboardEntry[];
  leaderboardError: string;
}>();
</script>

<template>
  <section class="result-panel">
    <p class="eyebrow">MATCH RESULT</p>
    <h2>{{ status === 'ABORTED' ? '对局已中止' : '对局结束' }}</h2>
    <p v-if="status === 'FINISHED'" class="muted">
      {{ winnerId === null ? '本局平局' : winnerId === userId ? '你赢了！' : '对手获胜' }}
    </p>
    <div class="score-line">
      <span>你的得分 {{ ownScore }}</span>
      <b>:</b>
      <span>对手得分 {{ opponentScore }}</span>
    </div>
    <div class="leaderboard">
      <h3>排行榜</h3>
      <p v-if="leaderboardError" class="error-text">{{ leaderboardError }}</p>
      <p v-else-if="leaderboard.length === 0" class="muted">暂无排行数据</p>
      <ol v-else>
        <li v-for="entry in leaderboard" :key="entry.userId">
          <span>{{ entry.userId }}</span>
          <strong>{{ entry.score }}</strong>
        </li>
      </ol>
    </div>
  </section>
</template>
