import type { Room } from '../domain/room.js';

export interface RoomRepository {
  create(room: Room): Promise<void>;
  findById(roomId: string): Promise<Room | null>;
}
