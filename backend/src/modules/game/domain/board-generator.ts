import { canConnect } from './path-validator.js';
import type { Board, Position } from './types.js';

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

function positionsMatch(first: Position, second: Position): boolean {
  return first.row === second.row && first.column === second.column;
}

function constructSolvableBoard(size: number, symbols: string[], random: () => number): Board | null {
  const board = emptyBoard(size);
  let remainingPositions = allPositions(size);

  for (const symbol of symbols) {
    const shuffledPositions = shuffled(remainingPositions, random);
    let selectedPair: [Position, Position] | null = null;

    for (let firstIndex = 0; firstIndex < shuffledPositions.length && !selectedPair; firstIndex += 1) {
      for (let secondIndex = firstIndex + 1; secondIndex < shuffledPositions.length; secondIndex += 1) {
        const first = shuffledPositions[firstIndex];
        const second = shuffledPositions[secondIndex];
        board.cells[first.row][first.column] = symbol;
        board.cells[second.row][second.column] = symbol;
        if (canConnect(board, first, second)) {
          selectedPair = [first, second];
        }
        if (!selectedPair) {
          board.cells[first.row][first.column] = null;
          board.cells[second.row][second.column] = null;
        }
        if (selectedPair) {
          break;
        }
      }
    }

    if (!selectedPair) {
      return null;
    }

    const [first, second] = selectedPair;
    remainingPositions = remainingPositions.filter(
      (position) => !positionsMatch(position, first) && !positionsMatch(position, second),
    );
  }

  return board;
}

function adjacentFallbackBoard(size: number, symbols: string[]): Board {
  const board = emptyBoard(size);
  symbols.forEach((symbol, pairIndex) => {
    const firstIndex = pairIndex * 2;
    const first = { row: Math.floor(firstIndex / size), column: firstIndex % size };
    const second = { row: Math.floor((firstIndex + 1) / size), column: (firstIndex + 1) % size };
    board.cells[first.row][first.column] = symbol;
    board.cells[second.row][second.column] = symbol;
  });
  return board;
}

function cloneBoard(board: Board): Board {
  return {
    size: board.size,
    cells: board.cells.map((row) => [...row]),
  };
}

function findLegalPair(board: Board): [Position, Position] | null {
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

export function reshuffleBoard(board: Board, random: () => number = Math.random): Board {
  const symbolCounts = new Map<string, number>();
  for (const cell of board.cells.flat()) {
    if (cell !== null) {
      symbolCounts.set(cell, (symbolCounts.get(cell) ?? 0) + 1);
    }
  }

  const pairSymbols: string[] = [];
  for (const [symbol, count] of symbolCounts) {
    for (let pairIndex = 0; pairIndex < Math.floor(count / 2); pairIndex += 1) {
      pairSymbols.push(symbol);
    }
  }

  if (pairSymbols.length * 2 !== board.cells.flat().filter((cell) => cell !== null).length) {
    return cloneBoard(board);
  }

  const shuffledSymbols = shuffled(pairSymbols, random);
  return constructSolvableBoard(board.size, shuffledSymbols, random)
    ?? adjacentFallbackBoard(board.size, shuffledSymbols);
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
  return constructSolvableBoard(size, shuffled(boardSymbols, random), random)
    ?? adjacentFallbackBoard(size, shuffled(boardSymbols, random));
}
