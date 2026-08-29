import type { Board } from './types.js';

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
  if (uniqueSymbols.length < pairCount) {
    throw new Error('Not enough symbols for board');
  }

  const values = uniqueSymbols.slice(0, pairCount).flatMap((symbol) => [symbol, symbol]);
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
  }

  return {
    size,
    cells: Array.from({ length: size }, (_, row) => values.slice(row * size, (row + 1) * size)),
  };
}
