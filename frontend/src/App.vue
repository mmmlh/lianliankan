<script setup lang="ts">
import { onMounted, ref } from 'vue';
import LoginView from './views/LoginView.vue';
import MatchmakingView from './views/MatchmakingView.vue';
import GameView from './views/GameView.vue';
import { useAuthStore } from './stores/auth-store.js';
import { useMatchStore } from './stores/match-store.js';

const auth = useAuthStore();
const match = useMatchStore();
const loginError = ref('');
const loginLoading = ref(false);

onMounted(() => {
  if (auth.token) {
    void match.restore(auth.token);
  }
});

async function handleLogin(email: string, password: string): Promise<void> {
  loginLoading.value = true;
  loginError.value = '';
  try {
    await auth.signIn(email, password);
    await match.join(auth.token);
  } catch (error: unknown) {
    loginError.value = error instanceof Error ? error.message : '登录失败';
  } finally {
    loginLoading.value = false;
  }
}

async function handleRegister(email: string, password: string, displayName: string): Promise<void> {
  loginLoading.value = true;
  loginError.value = '';
  try {
    await auth.signUp(email, password, displayName);
    await match.join(auth.token);
  } catch (error: unknown) {
    loginError.value = error instanceof Error ? error.message : '注册失败';
  } finally {
    loginLoading.value = false;
  }
}

async function joinMatch(): Promise<void> {
  await match.join(auth.token);
}

async function leaveMatch(): Promise<void> {
  await match.leave(auth.token);
}

function signOut(): void {
  void leaveMatch();
  auth.signOut();
}
</script>

<template>
  <main class="app-shell">
    <header class="app-header">
      <div>
        <p class="eyebrow">REALTIME ARCADE</p>
        <h1>Link Duel</h1>
      </div>
      <button v-if="auth.user" class="ghost-button" type="button" @click="signOut">退出登录</button>
    </header>

    <LoginView
      v-if="!auth.token"
      :error-message="loginError"
      :loading="loginLoading"
      @register="handleRegister"
      @submit="handleLogin"
    />
    <GameView
      v-else-if="match.status === 'matched'"
      :room-id="match.roomId"
      :token="auth.token"
      :user-id="auth.user?.id ?? ''"
      @exit="leaveMatch"
    />
    <MatchmakingView
      v-else
      :error-message="match.errorMessage"
      :status="match.status"
      @join="joinMatch"
      @leave="leaveMatch"
    />
  </main>
</template>
