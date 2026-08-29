export type Position = {
  row: number;
  column: number;
};

export type Cell = string | null;

export type Board = {
  size: number;
  cells: Array<Array<Cell>>;
};
