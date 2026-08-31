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

function findRemovablePairs(board: Board, random: () => number): Pair[] {
  const positions = allPositions(board.size).filter(
    (position) => board.cells[position.row][position.column] !== null,
  );
  const candidates: Pair[] = [];

  for (let firstIndex = 0; firstIndex < positions.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < positions.length; secondIndex += 1) {
      const first = positions[firstIndex];
      const second = positions[secondIndex];
      if (Math.abs(first.row - second.row) + Math.abs(first.column - second.column) === 1) {
        continue;
      }

      const firstValue = board.cells[first.row][first.column];
      const secondValue = board.cells[second.row][second.column];
      if (firstValue === null || secondValue === null) {
        continue;
      }

      board.cells[first.row][first.column] = '__candidate__';
      board.cells[second.row][second.column] = '__candidate__';
      const connectable = canConnect(board, first, second);
      board.cells[first.row][first.column] = firstValue;
      board.cells[second.row][second.column] = secondValue;
      if (connectable) {
        candidates.push([first, second]);
      }
    }
  }

  return shuffled(candidates, random);
}

function placePairsFromEmptyBoard(
  size: number,
  boardSymbols: string[],
  removalSequence: Pair[],
): ConstructionResult | null {
  const board = emptyBoard(size);
  const solution = removalSequence.slice().reverse();

  for (let index = 0; index < solution.length; index += 1) {
    const [first, second] = solution[index];
    if (
      board.cells[first.row][first.column] !== null
      || board.cells[second.row][second.column] !== null
    ) {
      return null;
    }

    board.cells[first.row][first.column] = boardSymbols[index];
    board.cells[second.row][second.column] = boardSymbols[index];
    if (!canConnect(board, first, second)) {
      return null;
    }
  }

  return replaySolution(board, solution) ? { board, solution } : null;
}

function constructSolvableBoard(
  size: number,
  boardSymbols: string[],
  random: () => number,
): ConstructionResult | null {
  const workingBoard = {
    size,
    cells: Array.from({ length: size }, (_, row) => Array.from(
      { length: size },
      (_, column) => `__occupied_${row}_${column}__`,
    )),
  } satisfies Board;
  const removalSequence: Pair[] = [];

  while (workingBoard.cells.flat().some((cell) => cell !== null)) {
    const candidates = findRemovablePairs(workingBoard, random);
    const selectedPair = candidates[0];
    if (!selectedPair) {
      return null;
    }
    removalSequence.push(selectedPair);
    for (const position of selectedPair) {
      workingBoard.cells[position.row][position.column] = null;
    }
  }

  return placePairsFromEmptyBoard(size, shuffled(boardSymbols, random), removalSequence);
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

export function findClearableSequence(board: Board): Pair[] | null {
  const memo = new Map<string, Pair[] | null>();

  function search(current: Board): Pair[] | null {
    if (current.cells.flat().every((cell) => cell === null)) {
      return [];
    }

    const key = current.cells.map((row) => row.join('|')).join('/');
    if (memo.has(key)) {
      return memo.get(key) ?? null;
    }

    const positions = allPositions(current.size);
    for (let firstIndex = 0; firstIndex < positions.length; firstIndex += 1) {
      const first = positions[firstIndex];
      if (current.cells[first.row][first.column] === null) {
        continue;
      }
      for (let secondIndex = firstIndex + 1; secondIndex < positions.length; secondIndex += 1) {
        const second = positions[secondIndex];
        if (!canConnect(current, first, second)) {
          continue;
        }

        const next = cloneBoard(current);
        next.cells[first.row][first.column] = null;
        next.cells[second.row][second.column] = null;
        const suffix = search(next);
        if (suffix !== null) {
          const result: Pair[] = [[first, second], ...suffix];
          memo.set(key, result);
          return result;
        }
      }
    }

    memo.set(key, null);
    return null;
  }

  return search(cloneBoard(board));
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
