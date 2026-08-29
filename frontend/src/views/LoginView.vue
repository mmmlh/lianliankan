<script setup lang="ts">
import { ref } from 'vue';

defineProps<{
  loading: boolean;
  errorMessage: string;
}>();

const emit = defineEmits<{
  submit: [email: string, password: string];
}>();

const email = ref('player_a@example.com');
const password = ref('Test123456!');

function submit(): void {
  emit('submit', email.value.trim(), password.value);
}
</script>

<template>
  <section class="panel auth-panel" data-testid="login-view">
    <div class="panel-heading">
      <p class="eyebrow">1V1 ONLINE</p>
      <h2>登录后开始对战</h2>
      <p class="muted">连接相同棋盘，和另一位玩家比拼消除速度。</p>
    </div>
    <form class="form-stack" @submit.prevent="submit">
      <label>
        邮箱
        <input v-model="email" autocomplete="email" type="email" required />
      </label>
      <label>
        密码
        <input v-model="password" autocomplete="current-password" type="password" required />
      </label>
      <p v-if="errorMessage" class="error-text">{{ errorMessage }}</p>
      <button class="primary-button" :disabled="loading" type="submit">
        {{ loading ? '登录中…' : '进入游戏' }}
      </button>
    </form>
    <p class="hint">演示账号：player_a@example.com / Test123456!</p>
  </section>
</template>
