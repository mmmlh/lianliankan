import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ResultPanel from '../../src/components/ResultPanel.vue';

describe('ResultPanel', () => {
  it('shows the leaderboard after the match result', () => {
    const wrapper = mount(ResultPanel, {
      props: {
        status: 'FINISHED',
        ownScore: 3,
        opponentScore: 1,
        winnerId: 'user-1',
        userId: 'user-1',
        leaderboard: [
          { userId: 'user-1', score: 8 },
          { userId: 'user-2', score: 4 },
        ],
        leaderboardError: '',
      },
    });

    expect(wrapper.text()).toContain('排行榜');
    expect(wrapper.text()).toContain('user-1');
    expect(wrapper.text()).toContain('user-2');
  });
});
