import { describe, expect, it } from 'vitest';
import { createBoard } from '../../src/modules/game/domain/board-generator.js';
import { canConnect } from '../../src/modules/game/domain/path-validator.js';
import type { Board, Position } from '../../src/modules/game/domain/types.js';

const symbols = Array.from({ length: 32 }, (_, index) => `S${index}`);

function findLegalPair(board: Board): [Position, Position] | null {
  for (let firstRow = 0; firstRow < board.size; firstRow += 1) {
    for (let firstColumn = 0; firstColumn < board.size; firstColumn += 1) {
      if (board.cells[firstRow][firstColumn] === null) {
        continue;
      }
      for (let secondRow = firstRow; secondRow < board.size; secondRow += 1) {
        for (
          let secondColumn = secondRow === firstRow ? firstColumn + 1 : 0;
          secondColumn < board.size;
          secondColumn += 1
        ) {
          if (canConnect(
            board,
            { row: firstRow, column: firstColumn },
            { row: secondRow, column: secondColumn },
          )) {
            return [
              { row: firstRow, column: firstColumn },
              { row: secondRow, column: secondColumn },
            ];
          }
        }
      }
    }
  }
  return null;
}

function countAdjacentMatchingPairs(board: Board): number {
  let count = 0;
  for (let row = 0; row < board.size; row += 1) {
    for (let column = 0; column < board.size; column += 1) {
      const symbol = board.cells[row][column];
      if (symbol === null) {
        continue;
      }
      if (column + 1 < board.size && board.cells[row][column + 1] === symbol) {
        count += 1;
      }
      if (row + 1 < board.size && board.cells[row + 1][column] === symbol) {
        count += 1;
      }
    }
  }
  return count;
}

function removePair(board: Board, pair: [Position, Position]): void {
  for (const position of pair) {
    board.cells[position.row][position.column] = null;
  }
}

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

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

  it.each([
    [6, 1],
    [6, 17],
    [6, 99],
    [8, 1],
    [8, 17],
    [8, 99],
  ])('creates a clearable board without a fixed adjacent fallback for size %i and seed %i', (size, seed) => {
    const board = createBoard(size, symbols, seededRandom(seed));
    let remainingCells = board.size * board.size;

    expect(countAdjacentMatchingPairs(board)).toBeLessThan(board.size * board.size / 2);
    while (remainingCells > 0) {
      const pair = findLegalPair(board);
      expect(pair).not.toBeNull();
      removePair(board, pair!);
      remainingCells -= 2;
    }

    expect(board.cells.flat().every((cell) => cell === null)).toBe(true);
  });

  it('rejects odd sizes and insufficient symbols', () => {
    expect(() => createBoard(5, symbols)).toThrowError('Board size must be a positive even number');
    expect(() => createBoard(6, ['A', 'B'])).toThrowError('Not enough symbols for board');
    expect(() => createBoard(2, ['A', ''])).toThrowError('Symbols must be non-empty');
  });
});
