import type { Room } from '../domain/room.js';
import type { RoomRepository } from '../ports/room-repository.js';

export class RoomAccessError extends Error {
  public readonly code = 'ROOM_FORBIDDEN';

  public constructor() {
    super('Room does not exist or user is not a member');
  }
}

export class RoomService {
  public constructor(private readonly rooms: RoomRepository) {}

  async getState(roomId: string, userId: string): Promise<Room> {
    const room = await this.rooms.findById(roomId);
    if (!room || !room.playerIds.includes(userId)) {
      throw new RoomAccessError();
    }
    return room;
  }
}
