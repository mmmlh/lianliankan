import type { Prisma, PrismaClient } from '@prisma/client';
import type { Match, MatchStatus } from '../../modules/matchmaking/domain/match.js';
import type { MatchRepository } from '../../modules/matchmaking/ports/match-repository.js';
import type { SettlementResult } from '../../modules/settlement/domain/settlement.js';

function toMatch(match: {
  id: string;
  roomId: string;
  status: string;
  startedAt: Date | null;
  finishedAt: Date | null;
  winnerId: string | null;
  settlementVersion: number;
}): Match {
  return {
    id: match.id,
    roomId: match.roomId,
    status: match.status as MatchStatus,
    startedAt: match.startedAt,
    finishedAt: match.finishedAt,
    winnerId: match.winnerId,
    settlementVersion: match.settlementVersion,
  };
}

export class PrismaMatchRepository implements MatchRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  async create(match: Match): Promise<void> {
    await this.prisma.match.create({
      data: {
        id: match.id,
        roomId: match.roomId,
        status: match.status,
        startedAt: match.startedAt,
        finishedAt: match.finishedAt,
        winnerId: match.winnerId,
        settlementVersion: match.settlementVersion,
      },
    });
  }

  async findById(matchId: string): Promise<Match | null> {
    const match = await this.prisma.match.findUnique({ where: { id: matchId } });
    return match ? toMatch(match) : null;
  }

  async finishOnce(matchId: string, result: SettlementResult): Promise<boolean> {
    return this.prisma.$transaction(async (transaction: Prisma.TransactionClient) => {
      const match = await transaction.match.findUnique({ where: { id: matchId } });
      if (!match || match.status !== 'PLAYING') {
        return false;
      }

      await transaction.match.update({
        where: { id: matchId },
        data: {
          status: 'FINISHED',
          finishedAt: new Date(),
          winnerId: result.winnerId,
          settlementReason: result.reason,
          settlementVersion: { increment: 1 },
        },
      });

      for (const [userId, score] of Object.entries(result.scores)) {
        await transaction.matchPlayer.update({
          where: { matchId_userId: { matchId, userId } },
          data: {
            score,
            result: result.winnerId === null ? 'DRAW' : result.winnerId === userId ? 'WIN' : 'LOSS',
          },
        });
      }
      return true;
    });
  }
}
