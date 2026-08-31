import { canConnect } from './path-validator.js';
import type { Board, Position } from './types.js';

type Pair = [Position, Position];

type ConstructionResult = {
  board: Board;
  solution: Pair[];
};

function allPositions(size: number): Position[] {
  return Array.from({ length: size * size }, (_, index) => ({
    row: Math.floor(index / size),
    column: index % size,
  }));
}

function emptyBoard(size: number): Board {
  return {
    size,
    cells: Array.from({ length: size }, () => Array<string | null>(size).fill(null)),
  };
}

function shuffled<T>(values: T[], random: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function cloneBoard(board: Board): Board {
  return {
    size: board.size,
    cells: board.cells.map((row) => [...row]),
  };
}

function replaySolution(board: Board, solution: Pair[]): boolean {
  const replay = cloneBoard(board);

  for (let index = solution.length - 1; index >= 0; index -= 1) {
    const [first, second] = solution[index];
    if (!canConnect(replay, first, second)) {
      return false;
    }
    replay.cells[first.row][first.column] = null;
    replay.cells[second.row][second.column] = null;
  }

  return replay.cells.flat().every((cell) => cell === null);
}

function transformPosition(position: Position, size: number, transform: number): Position {
  const last = size - 1;
  const { row, column } = position;
  switch (transform) {
    case 1:
      return { row: column, column: last - row };
    case 2:
      return { row: last - row, column: last - column };
    case 3:
      return { row: last - column, column: row };
    case 4:
      return { row, column: last - column };
    case 5:
      return { row: last - row, column };
    case 6:
      return { row: column, column: row };
    case 7:
      return { row: last - column, column: last - row };
    default:
      return position;
  }
}

function layerRemovalPairs(size: number): Pair[] {
  const pairs: Pair[] = [];

  for (let layer = 0; layer < size / 2; layer += 1) {
    const last = size - 1 - layer;
    const width = last - layer + 1;

    if (width === 2) {
      pairs.push(
        [{ row: layer, column: layer }, { row: layer, column: last }],
        [{ row: last, column: layer }, { row: last, column: last }],
      );
      continue;
    }

    const half = width / 2;
    for (let offset = 0; offset < half; offset += 1) {
      pairs.push([
        { row: layer, column: layer + offset },
        { row: layer, column: layer + offset + half },
      ]);
    }
    for (let offset = 0; offset < half; offset += 1) {
      pairs.push([
        { row: last, column: layer + offset },
        { row: last, column: layer + offset + half },
      ]);
    }
    for (let row = layer + 1; row < last; row += 1) {
      pairs.push([
        { row, column: layer },
        { row, column: last },
      ]);
    }
  }

  return pairs;
}

function constructSolvableBoard(
  size: number,
  boardSymbols: string[],
  random: () => number,
): ConstructionResult | null {
  const board = emptyBoard(size);
  const transform = Math.min(7, Math.floor(random() * 8));
  const removalPairs = layerRemovalPairs(size).map(([first, second]) => [
    transformPosition(first, size, transform),
    transformPosition(second, size, transform),
  ] as Pair);
  const solution = removalPairs.slice().reverse();

  for (let index = 0; index < solution.length; index += 1) {
    const [first, second] = solution[index];
    const symbol = boardSymbols[index];
    board.cells[first.row][first.column] = symbol;
    board.cells[second.row][second.column] = symbol;
    if (!canConnect(board, first, second)) {
      return null;
    }
  }

  return replaySolution(board, solution) ? { board, solution } : null;
}

function findLegalPair(board: Board): Pair | null {
  const positions = allPositions(board.size);
  for (let firstIndex = 0; firstIndex < positions.length; firstIndex += 1) {
    const first = positions[firstIndex];
    if (board.cells[first.row][first.column] === null) {
      continue;
    }
    for (let secondIndex = firstIndex + 1; secondIndex < positions.length; secondIndex += 1) {
      const second = positions[secondIndex];
      if (canConnect(board, first, second)) {
        return [first, second];
      }
    }
  }
  return null;
}

export function hasLegalMove(board: Board): boolean {
  return findLegalPair(board) !== null;
}

export function createBoard(
  size: number,
  symbols: string[],
  random: () => number = Math.random,
): Board {
  if (!Number.isInteger(size) || size <= 0 || size % 2 !== 0) {
    throw new Error('Board size must be a positive even number');
  }

  const pairCount = (size * size) / 2;
  const uniqueSymbols = [...new Set(symbols)];
  if (uniqueSymbols.some((symbol) => symbol.length === 0)) {
    throw new Error('Symbols must be non-empty');
  }
  if (uniqueSymbols.length < pairCount) {
    throw new Error('Not enough symbols for board');
  }

  const boardSymbols = uniqueSymbols.slice(0, pairCount);
  const maxAttempts = 8;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const result = constructSolvableBoard(size, shuffled(boardSymbols, random), random);
    if (result) {
      return result.board;
    }
  }

  throw new Error(`Unable to generate a clearable ${size}x${size} board`);
}
