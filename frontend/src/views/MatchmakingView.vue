<script setup lang="ts">
defineProps<{
  status: 'idle' | 'waiting' | 'matched';
  errorMessage: string;
}>();

const emit = defineEmits<{
  join: [];
  leave: [];
}>();
</script>

<template>
  <section class="panel matchmaking-panel" data-testid="matchmaking-view">
    <div class="match-orb" :class="{ searching: status === 'waiting' }"></div>
    <p class="eyebrow">MATCHMAKING</p>
    <h2>{{ status === 'waiting' ? '正在寻找对手' : '准备开始一局？' }}</h2>
    <p class="muted">
      {{ status === 'waiting' ? '匹配成功后会自动进入共享棋盘。' : '系统会为你创建一个实时 1v1 房间。' }}
    </p>
    <p v-if="errorMessage" class="error-text">{{ errorMessage }}</p>
    <div class="button-row">
      <button v-if="status !== 'waiting'" class="primary-button" type="button" @click="emit('join')">
        开始匹配
      </button>
      <button v-else class="secondary-button" type="button" @click="emit('leave')">取消匹配</button>
    </div>
  </section>
</template>
