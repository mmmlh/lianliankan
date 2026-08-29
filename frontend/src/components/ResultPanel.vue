<script setup lang="ts">
defineProps<{
  status: 'FINISHED' | 'ABORTED';
  ownScore: number;
  opponentScore: number;
  winnerId: string | null;
  userId: string;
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
  </section>
</template>
