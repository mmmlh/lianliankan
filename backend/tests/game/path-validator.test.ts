import { describe, expect, it } from 'vitest';
import { canConnect } from '../../src/modules/game/domain/path-validator.js';
import type { Board } from '../../src/modules/game/domain/types.js';

function board(cells: Array<Array<string | null>>): Board {
  return { size: cells.length, cells };
}

describe('canConnect', () => {
  it('accepts a straight horizontal or vertical path', () => {
    expect(canConnect(board([
      ['A', null, null, 'A'],
      [null, null, null, null],
      [null, null, null, null],
      [null, null, null, null],
    ]), { row: 0, column: 0 }, { row: 0, column: 3 })).toBe(true);

    expect(canConnect(board([
      ['A', null, null],
      [null, null, null],
      ['A', null, null],
    ]), { row: 0, column: 0 }, { row: 2, column: 0 })).toBe(true);
  });

  it('accepts a path with one or two turns', () => {
    expect(canConnect(board([
      ['A', null],
      [null, 'A'],
    ]), { row: 0, column: 0 }, { row: 1, column: 1 })).toBe(true);

    expect(canConnect(board([
      ['A', null, 'X'],
      ['X', null, 'X'],
      ['X', null, 'A'],
    ]), { row: 0, column: 0 }, { row: 2, column: 2 })).toBe(true);
  });

  it('accepts a route around the virtual outer border', () => {
    expect(canConnect(board([
      ['A', 'X', 'A'],
      ['X', 'X', 'X'],
      ['X', 'X', 'X'],
    ]), { row: 0, column: 0 }, { row: 0, column: 2 })).toBe(true);
  });

  it('rejects blocked, mismatched, removed, identical, and out-of-range positions', () => {
    expect(canConnect(board([
      ['X', 'X', 'X'],
      ['X', 'A', 'X'],
      ['X', 'X', 'A'],
    ]), { row: 1, column: 1 }, { row: 2, column: 2 })).toBe(false);

    expect(canConnect(board([['A', 'B']]), { row: 0, column: 0 }, { row: 0, column: 1 })).toBe(false);
    expect(canConnect(board([['A', null]]), { row: 0, column: 0 }, { row: 0, column: 1 })).toBe(false);
    expect(canConnect(board([['A', 'A']]), { row: 0, column: 0 }, { row: 0, column: 0 })).toBe(false);
    expect(canConnect(board([['A', 'A']]), { row: 0, column: 0 }, { row: 1, column: 0 })).toBe(false);
  });
});
