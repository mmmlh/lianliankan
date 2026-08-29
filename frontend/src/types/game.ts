export type Position = {
  row: number;
  column: number;
};

export type Board = {
  size: number;
  cells: Array<Array<string | null>>;
};

export type PlayerGameState = {
  userId: string;
  score: number;
  connected: boolean;
  selected: Position | null;
};

export type GameState = {
  matchId: string;
  roomId: string;
  board: Board;
  players: Record<string, PlayerGameState>;
  status: 'WAITING' | 'READY' | 'PLAYING' | 'FINISHED' | 'ABORTED';
};
