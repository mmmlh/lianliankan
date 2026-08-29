import { defineStore } from 'pinia';
import { ref } from 'vue';
import { login } from '../api/auth-api.js';
import type { User } from '../types/api.js';

const tokenKey = 'link-duel-token';
const userKey = 'link-duel-user';

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem(tokenKey) ?? '');
  const user = ref<User | null>(JSON.parse(localStorage.getItem(userKey) ?? 'null') as User | null);
  const errorMessage = ref('');

  async function signIn(email: string, password: string): Promise<void> {
    const result = await login(email, password);
    token.value = result.token;
    user.value = result.user;
    localStorage.setItem(tokenKey, result.token);
    localStorage.setItem(userKey, JSON.stringify(result.user));
    errorMessage.value = '';
  }

  function signOut(): void {
    token.value = '';
    user.value = null;
    localStorage.removeItem(tokenKey);
    localStorage.removeItem(userKey);
  }

  return { token, user, errorMessage, signIn, signOut };
});
