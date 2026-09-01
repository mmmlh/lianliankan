import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { PrismaMatchRepository } from '../../src/infrastructure/repositories/prisma-match-repository.js';
import type { Match } from '../../src/modules/matchmaking/domain/match.js';
import type { SettlementResult } from '../../src/modules/settlement/domain/settlement.js';

const match: Match = {
  id: 'match-1',
  roomId: 'room-1',
  status: 'READY',
  startedAt: null,
  finishedAt: null,
  winnerId: null,
  settlementVersion: 0,
};

describe('PrismaMatchRepository', () => {
  it('creates MatchPlayer rows together with a match', async () => {
    const create = vi.fn().mockResolvedValue(match);
    const prisma = { match: { create } } as unknown as PrismaClient;
    const repository = new PrismaMatchRepository(prisma);

    await repository.create(match, ['user-1', 'user-2']);

    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        matchPlayers: { create: [{ userId: 'user-1' }, { userId: 'user-2' }] },
      }),
    }));
  });

  it('atomically starts only a READY match', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const prisma = { match: { updateMany } } as unknown as PrismaClient;
    const repository = new PrismaMatchRepository(prisma);
    const startedAt = new Date('2026-08-31T00:00:00.000Z');

    await expect(repository.startOnce('match-1', startedAt)).resolves.toBe(true);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'match-1', status: 'READY' },
      data: { status: 'PLAYING', startedAt },
    });
  });

  it('persists disconnect timeout matches as ABORTED', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const updatePlayer = vi.fn().mockResolvedValue(undefined);
    const transaction = {
      match: { updateMany },
      matchPlayer: { update: updatePlayer },
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (value: typeof transaction) => Promise<boolean>) => callback(transaction)),
    } as unknown as PrismaClient;
    const repository = new PrismaMatchRepository(prisma);
    const result: SettlementResult = {
      matchId: 'match-1',
      winnerId: 'user-1',
      scores: { 'user-1': 1, 'user-2': 0 },
      reason: 'DISCONNECT_TIMEOUT',
    };

    await expect(repository.finishOnce('match-1', result)).resolves.toBe(true);

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'match-1', status: 'PLAYING' },
      data: expect.objectContaining({ status: 'ABORTED' }),
    }));
  });

  it('returns false when another settlement already changed the match status', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 0 });
    const updatePlayer = vi.fn().mockResolvedValue(undefined);
    const transaction = {
      match: { updateMany },
      matchPlayer: { update: updatePlayer },
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (value: typeof transaction) => Promise<boolean>) => callback(transaction)),
    } as unknown as PrismaClient;
    const repository = new PrismaMatchRepository(prisma);
    const result: SettlementResult = {
      matchId: 'match-1',
      winnerId: 'user-1',
      scores: { 'user-1': 1, 'user-2': 0 },
      reason: 'BOARD_CLEARED',
    };

    await expect(repository.finishOnce('match-1', result)).resolves.toBe(false);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'match-1', status: 'PLAYING' },
    }));
    expect(updatePlayer).not.toHaveBeenCalled();
  });
});
