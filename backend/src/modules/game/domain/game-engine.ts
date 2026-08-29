import { canConnect } from './path-validator.js';
import type { Board, Position } from './types.js';

function countTurns(board: Board, first: Position, second: Position): number {
  if (first.row === second.row || first.column === second.column) {
    return 0;
  }
  const firstCorner = { row: first.row, column: second.column };
  const secondCorner = { row: second.row, column: first.column };
  if (board.cells[firstCorner.row][firstCorner.column] === null
      && board.cells[secondCorner.row][secondCorner.column] === null) {
    return 1;
  }
  return 2;
}

export function applyMove(
  board: Board,
  first: Position,
  second: Position,
): { board: Board; turns: number } | null {
  if (!canConnect(board, first, second)) {
    return null;
  }

  const nextBoard: Board = {
    size: board.size,
    cells: board.cells.map((row) => [...row]),
  };
  nextBoard.cells[first.row][first.column] = null;
  nextBoard.cells[second.row][second.column] = null;
  return { board: nextBoard, turns: countTurns(board, first, second) };
}
