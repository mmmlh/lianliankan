import type { Redis } from 'ioredis';
import type { Room } from '../../modules/room/domain/room.js';
import type { RoomRepository } from '../../modules/room/ports/room-repository.js';

const keyFor = (roomId: string): string => `link-duel:room:${roomId}`;

export class RedisRoomRepository implements RoomRepository {
  public constructor(private readonly redis: Redis) {}

  async create(room: Room): Promise<void> {
    await this.redis.set(keyFor(room.id), JSON.stringify(room), 'EX', 60 * 60);
  }

  async findById(roomId: string): Promise<Room | null> {
    const value = await this.redis.get(keyFor(roomId));
    return value ? JSON.parse(value) as Room : null;
  }

  async delete(roomId: string): Promise<void> {
    await this.redis.del(keyFor(roomId));
  }

  async updateStatus(roomId: string, status: Room['status']): Promise<void> {
    const room = await this.findById(roomId);
    if (room) {
      await this.redis.set(keyFor(roomId), JSON.stringify({ ...room, status }), 'EX', 60 * 60);
    }
  }
}
