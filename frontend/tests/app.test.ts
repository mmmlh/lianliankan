import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../src/App.vue';

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows the login view when no session exists', () => {
    const wrapper = mount(App, { global: { plugins: [createPinia()] } });

    expect(wrapper.find('[data-testid="login-view"]').exists()).toBe(true);
  });
});
