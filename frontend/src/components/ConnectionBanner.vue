<script setup lang="ts">
defineProps<{
  state: 'connected' | 'disconnected';
}>();
</script>

<template>
  <div class="connection-banner" :class="state">
    <span class="status-dot"></span>
    {{ state === 'connected' ? '实时连接正常' : '连接已断开，正在等待重连…' }}
  </div>
</template>
