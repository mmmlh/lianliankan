export type RoomStatus = 'WAITING' | 'READY' | 'PLAYING' | 'FINISHED' | 'ABORTED';

export type Room = {
  id: string;
  matchId: string;
  playerIds: string[];
  status: RoomStatus;
};
