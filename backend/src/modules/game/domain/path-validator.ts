import type { Board, Position } from './types.js';

type Direction = 0 | 1 | 2 | 3;

type SearchState = {
  row: number;
  column: number;
  direction: Direction | null;
  turns: number;
};

const directions: Array<{ row: number; column: number }> = [
  { row: -1, column: 0 },
  { row: 0, column: 1 },
  { row: 1, column: 0 },
  { row: 0, column: -1 },
];

function isPositionInside(board: Board, position: Position): boolean {
  return position.row >= 0
    && position.row < board.size
    && position.column >= 0
    && position.column < board.size;
}

function stateKey(state: SearchState): string {
  return `${state.row}:${state.column}:${state.direction ?? 'start'}:${state.turns}`;
}

export function canConnect(board: Board, first: Position, second: Position): boolean {
  if (!isPositionInside(board, first) || !isPositionInside(board, second)) {
    return false;
  }
  if (first.row === second.row && first.column === second.column) {
    return false;
  }
  const symbol = board.cells[first.row][first.column];
  if (!symbol || board.cells[second.row][second.column] !== symbol) {
    return false;
  }

  const paddedSize = board.size + 2;
  const start = { row: first.row + 1, column: first.column + 1 };
  const target = { row: second.row + 1, column: second.column + 1 };
  const queue: SearchState[] = [{ ...start, direction: null, turns: 0 }];
  const visited = new Set<string>([stateKey(queue[0])]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      continue;
    }

    for (let directionIndex = 0; directionIndex < directions.length; directionIndex += 1) {
      const direction = directionIndex as Direction;
      const next = {
        row: current.row + directions[direction].row,
        column: current.column + directions[direction].column,
      };
      if (next.row < 0 || next.row >= paddedSize || next.column < 0 || next.column >= paddedSize) {
        continue;
      }

      const turns = current.direction === null || current.direction === direction
        ? current.turns
        : current.turns + 1;
      if (turns > 2) {
        continue;
      }

      const isTarget = next.row === target.row && next.column === target.column;
      const isEmpty = next.row === 0
        || next.row === paddedSize - 1
        || next.column === 0
        || next.column === paddedSize - 1
        || board.cells[next.row - 1][next.column - 1] === null;
      if (!isTarget && !isEmpty) {
        continue;
      }
      if (isTarget) {
        return true;
      }

      const nextState: SearchState = {
        ...next,
        direction,
        turns,
      };
      const key = stateKey(nextState);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push(nextState);
      }
    }
  }

  return false;
}
