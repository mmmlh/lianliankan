import { describe, expect, it } from 'vitest';
import { createBoard } from '../../src/modules/game/domain/board-generator.js';

const symbols = Array.from({ length: 18 }, (_, index) => `S${index}`);

describe('createBoard', () => {
  it('creates an even board with exactly two cells for every symbol', () => {
    const board = createBoard(6, symbols, () => 0.25);
    const counts = board.cells.flat().reduce<Record<string, number>>((result, cell) => {
      if (cell !== null) {
        result[cell] = (result[cell] ?? 0) + 1;
      }
      return result;
    }, {});

    expect(board.size).toBe(6);
    expect(board.cells).toHaveLength(6);
    expect(board.cells.every((row) => row).valueOf()).toBeTruthy();
    expect(Object.values(counts)).toEqual(Array(18).fill(2));
  });

  it('is deterministic when the same random source is injected', () => {
    const first = createBoard(4, Array.from({ length: 8 }, (_, index) => `S${index}`), () => 0.5);
    const second = createBoard(4, Array.from({ length: 8 }, (_, index) => `S${index}`), () => 0.5);

    expect(second).toEqual(first);
  });

  it('rejects odd sizes and insufficient symbols', () => {
    expect(() => createBoard(5, symbols)).toThrowError('Board size must be a positive even number');
    expect(() => createBoard(6, ['A', 'B'])).toThrowError('Not enough symbols for board');
  });
});
