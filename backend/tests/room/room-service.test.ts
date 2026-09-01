import { describe, expect, it } from 'vitest';
import { RoomService, RoomAccessError } from '../../src/modules/room/app/room-service.js';
import type { Room } from '../../src/modules/room/domain/room.js';
import type { RoomRepository } from '../../src/modules/room/ports/room-repository.js';

class Rooms implements RoomRepository {
  constructor(private readonly room: Room) {}

  async create(): Promise<void> {}

  async delete(): Promise<void> {}

  async findById(roomId: string): Promise<Room | null> {
    return roomId === this.room.id ? this.room : null;
  }

  async updateStatus(): Promise<void> {}
}

describe('RoomService.getState', () => {
  it('returns room state to a member', async () => {
    const room: Room = { id: 'room-1', matchId: 'match-1', playerIds: ['user-1', 'user-2'], status: 'READY' };
    const service = new RoomService(new Rooms(room));

    await expect(service.getState('room-1', 'user-1')).resolves.toEqual(room);
  });

  it('rejects access by a non-member', async () => {
    const room: Room = { id: 'room-1', matchId: 'match-1', playerIds: ['user-1', 'user-2'], status: 'READY' };
    const service = new RoomService(new Rooms(room));

    await expect(service.getState('room-1', 'outsider')).rejects.toBeInstanceOf(RoomAccessError);
  });
});
