import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import GameBoard from '../../src/components/GameBoard.vue';

describe('GameBoard', () => {
  it('emits a zero-based position when a tile is clicked', async () => {
    const wrapper = mount(GameBoard, {
      props: {
        board: { size: 2, cells: [['🍎', null], [null, '🍎']] },
        selected: null,
      },
    });

    await wrapper.get('[data-position="0-0"]').trigger('click');

    expect(wrapper.emitted('select')).toEqual([[{ row: 0, column: 0 }]]);
  });

  it('marks the two cells involved in the latest move', () => {
    const wrapper = mount(GameBoard, {
      props: {
        board: { size: 2, cells: [['🍎', null], [null, '🍎']] },
        selected: null,
        highlighted: [{ row: 0, column: 0 }, { row: 1, column: 1 }],
      },
    });

    expect(wrapper.get('[data-position="0-0"]').classes()).toContain('move-highlight');
    expect(wrapper.get('[data-position="1-1"]').classes()).toContain('move-highlight');
  });
});
