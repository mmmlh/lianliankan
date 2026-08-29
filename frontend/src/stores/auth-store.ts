import { defineStore } from 'pinia';
import { ref } from 'vue';
import { login, register } from '../api/auth-api.js';
import type { User } from '../types/api.js';

const tokenKey = 'link-duel-token';
const userKey = 'link-duel-user';

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem(tokenKey) ?? '');
  const user = ref<User | null>(JSON.parse(localStorage.getItem(userKey) ?? 'null') as User | null);
  const errorMessage = ref('');

  async function signIn(email: string, password: string): Promise<void> {
    const result = await login(email, password);
    applySession(result.token, result.user);
  }

  async function signUp(email: string, password: string, displayName: string): Promise<void> {
    const result = await register(email, password, displayName);
    applySession(result.token, result.user);
  }

  function applySession(nextToken: string, nextUser: User): void {
    token.value = nextToken;
    user.value = nextUser;
    localStorage.setItem(tokenKey, nextToken);
    localStorage.setItem(userKey, JSON.stringify(nextUser));
    errorMessage.value = '';
  }

  function signOut(): void {
    token.value = '';
    user.value = null;
    localStorage.removeItem(tokenKey);
    localStorage.removeItem(userKey);
  }

  return { token, user, errorMessage, signIn, signUp, signOut };
});
