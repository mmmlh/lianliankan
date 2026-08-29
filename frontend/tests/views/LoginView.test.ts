import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import LoginView from '../../src/views/LoginView.vue';

describe('LoginView', () => {
  it('switches to registration and emits the registration form', async () => {
    const wrapper = mount(LoginView, {
      props: { errorMessage: '', loading: false },
    });

    await wrapper.get('[data-testid="register-toggle"]').trigger('click');
    await wrapper.get('input[type="text"]').setValue('New Player');
    await wrapper.get('input[type="email"]').setValue('new@example.com');
    await wrapper.get('input[type="password"]').setValue('Strong123!');
    await wrapper.get('form').trigger('submit');

    expect(wrapper.emitted('register')).toEqual([['new@example.com', 'Strong123!', 'New Player']]);
  });
});
