<script setup lang="ts">
import { ref } from 'vue';

const mode = ref<'login' | 'register'>('login');

defineProps<{
  loading: boolean;
  errorMessage: string;
}>();

const emit = defineEmits<{
  submit: [email: string, password: string];
  register: [email: string, password: string, displayName: string];
}>();

const email = ref('player_a@example.com');
const password = ref('Test123456!');
const displayName = ref('');

function submit(): void {
  if (mode.value === 'register') {
    emit('register', email.value.trim(), password.value, displayName.value.trim());
    return;
  }
  emit('submit', email.value.trim(), password.value);
}
</script>

<template>
  <section class="panel auth-panel" data-testid="login-view">
    <div class="panel-heading">
      <p class="eyebrow">1V1 ONLINE</p>
      <h2>{{ mode === 'login' ? '登录后开始对战' : '创建账号开始对战' }}</h2>
      <p class="muted">连接相同棋盘，和另一位玩家比拼消除速度。</p>
    </div>
    <form class="form-stack" @submit.prevent="submit">
      <label v-if="mode === 'register'">
        昵称
        <input v-model="displayName" autocomplete="nickname" type="text" maxlength="40" required />
      </label>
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
        {{ loading ? (mode === 'login' ? '登录中…' : '注册中…') : (mode === 'login' ? '进入游戏' : '创建账号') }}
      </button>
    </form>
    <button class="ghost-button auth-switch" data-testid="register-toggle" type="button" @click="mode = mode === 'login' ? 'register' : 'login'">
      {{ mode === 'login' ? '没有账号？立即注册' : '已有账号？返回登录' }}
    </button>
    <p v-if="mode === 'login'" class="hint">演示账号：player_a@example.com / Test123456!</p>
  </section>
</template>
