<script setup lang="ts">
defineProps<{
  score: number;
  remainingCells: number;
}>();
</script>

<template>
  <aside class="opponent-card">
    <div>
      <p class="eyebrow">OPPONENT</p>
      <strong>对手进度</strong>
    </div>
    <div class="opponent-score">{{ score }} <span>对</span></div>
    <p class="muted">棋盘剩余 {{ remainingCells }} 个图案</p>
  </aside>
</template>
