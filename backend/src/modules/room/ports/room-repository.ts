import type { Room } from '../domain/room.js';

export interface RoomRepository {
  create(room: Room): Promise<void>;
  delete(roomId: string): Promise<void>;
  findById(roomId: string): Promise<Room | null>;
  updateStatus(roomId: string, status: Room['status']): Promise<void>;
}
