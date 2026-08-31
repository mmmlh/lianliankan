import { describe, expect, it } from 'vitest';
import { createBoard, findClearableSequence } from '../../src/modules/game/domain/board-generator.js';
import { canConnect } from '../../src/modules/game/domain/path-validator.js';
import type { Board, Position } from '../../src/modules/game/domain/types.js';

const symbols = Array.from({ length: 32 }, (_, index) => `S${index}`);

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

function normalizedPairLayout(board: Board): string[] {
  const positionsBySymbol = new Map<string, string[]>();
  for (let row = 0; row < board.size; row += 1) {
    for (let column = 0; column < board.size; column += 1) {
      const symbol = board.cells[row][column];
      if (symbol !== null) {
        const positions = positionsBySymbol.get(symbol) ?? [];
        positions.push(`${row}:${column}`);
        positionsBySymbol.set(symbol, positions);
      }
    }
  }
  return [...positionsBySymbol.values()]
    .map((positions) => positions.sort().join('|'))
    .sort();
}

function removePair(board: Board, pair: [Position, Position]): void {
  for (const position of pair) {
    board.cells[position.row][position.column] = null;
  }
}

function replayClearableSequence(board: Board, sequence: Array<[Position, Position]>): void {
  const replay = {
    size: board.size,
    cells: board.cells.map((row) => [...row]),
  } satisfies Board;

  for (const pair of sequence) {
    expect(canConnect(replay, pair[0], pair[1])).toBe(true);
    removePair(replay, pair);
  }

  expect(replay.cells.flat().every((cell) => cell === null)).toBe(true);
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
    const counts = board.cells.flat().reduce<Record<string, number>>((result, cell) => {
      if (cell !== null) {
        result[cell] = (result[cell] ?? 0) + 1;
      }
      return result;
    }, {});

    expect(Object.keys(counts)).toHaveLength(size * size / 2);
    expect(Object.values(counts)).toEqual(Array(size * size / 2).fill(2));
    expect(countAdjacentMatchingPairs(board)).toBe(0);

    const sequence = findClearableSequence(board);
    expect(sequence).not.toBeNull();
    expect(sequence).toHaveLength(size * size / 2);
    replayClearableSequence(board, sequence!);
  });

  it('uses random positions instead of one fixed pair layout', () => {
    const first = createBoard(6, symbols, seededRandom(1));
    const second = createBoard(6, symbols, seededRandom(17));

    expect(normalizedPairLayout(second)).not.toEqual(normalizedPairLayout(first));
  });

  it('does not mutate the board while finding a clearable sequence', () => {
    const board = createBoard(6, symbols, seededRandom(99));
    const before = {
      size: board.size,
      cells: board.cells.map((row) => [...row]),
    } satisfies Board;

    expect(findClearableSequence(board)).not.toBeNull();
    expect(board).toEqual(before);
  });

  it('supports symbols containing memo-key separators', () => {
    const separatorSymbols = ['A|B', 'C/D', 'E|F/G', 'H', 'I|', '/J', 'K/L', 'M|N'];
    const board = createBoard(4, separatorSymbols, () => 0.5);
    const sequence = findClearableSequence(board);

    expect(sequence).not.toBeNull();
    expect(sequence).toHaveLength(8);
    replayClearableSequence(board, sequence!);
  });

  it('rejects odd sizes and insufficient symbols', () => {
    expect(() => createBoard(5, symbols)).toThrowError('Board size must be a positive even number');
    expect(() => createBoard(6, ['A', 'B'])).toThrowError('Not enough symbols for board');
    expect(() => createBoard(2, ['A', ''])).toThrowError('Symbols must be non-empty');
  });
});
