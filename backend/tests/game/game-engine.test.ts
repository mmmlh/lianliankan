import { describe, expect, it } from 'vitest';
import { applyMove } from '../../src/modules/game/domain/game-engine.js';
import type { Board } from '../../src/modules/game/domain/types.js';

function board(cells: Array<Array<string | null>>): Board {
  return { size: cells.length, cells };
}

describe('applyMove', () => {
  it('removes a legal pair and returns its turn count', () => {
    const result = applyMove(
      board([
        ['A', null],
        [null, 'A'],
      ]),
      { row: 0, column: 0 },
      { row: 1, column: 1 },
    );

    expect(result).toEqual({
      board: {
        size: 2,
        cells: [[null, null], [null, null]],
      },
      turns: 1,
    });
  });

  it('returns null and preserves the input board for an illegal pair', () => {
    const initial = board([
      ['A', 'B'],
      [null, null],
    ]);

    expect(applyMove(initial, { row: 0, column: 0 }, { row: 0, column: 1 })).toBeNull();
    expect(initial).toEqual(board([
      ['A', 'B'],
      [null, null],
    ]));
  });
});
