import type { User } from '../../src/modules/auth/domain/user.js';
import type { UserRepository } from '../../src/modules/auth/ports/user-repository.js';
import type { GameState } from '../../src/modules/game/domain/game-state.js';
import type { GameStateStore } from '../../src/modules/game/ports/game-state-store.js';
import type { Match } from '../../src/modules/matchmaking/domain/match.js';
import type { MatchRepository } from '../../src/modules/matchmaking/ports/match-repository.js';
import type { LeaderboardEntry, SettlementResult } from '../../src/modules/settlement/domain/settlement.js';
import type { LeaderboardRepository } from '../../src/modules/settlement/ports/leaderboard-repository.js';

export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, User>();

  add(user: User): void {
    this.users.set(user.id, user);
  }

  async create(user: User): Promise<void> {
    this.users.set(user.id, user);
  }

  async findByEmail(email: string): Promise<User | null> {
    return [...this.users.values()].find((user) => user.email === email) ?? null;
  }

  async verifyPassword(userId: string, password: string): Promise<boolean> {
    return this.users.get(userId)?.passwordHash === password;
  }
}

export class InMemoryMatchRepository implements MatchRepository {
  private readonly matches = new Map<string, Match>();
  private readonly settlements = new Map<string, SettlementResult>();
  readonly createdPlayerIds = new Map<string, string[]>();

  async create(match: Match, playerIds: string[] = []): Promise<void> {
    this.matches.set(match.id, { ...match });
    this.createdPlayerIds.set(match.id, [...playerIds]);
  }

  async findById(matchId: string): Promise<Match | null> {
    const match = this.matches.get(matchId);
    return match ? { ...match } : null;
  }

  async delete(matchId: string): Promise<void> {
    this.matches.delete(matchId);
    this.createdPlayerIds.delete(matchId);
  }

  async finishOnce(matchId: string, result: SettlementResult): Promise<boolean> {
    if (this.settlements.has(matchId)) {
      return false;
    }
    const match = this.matches.get(matchId);
    if (!match || match.status !== 'PLAYING') {
      return false;
    }
    this.settlements.set(matchId, { ...result, scores: { ...result.scores } });
    this.matches.set(matchId, {
      ...match,
      status: result.reason === 'DISCONNECT_TIMEOUT' ? 'ABORTED' : 'FINISHED',
      finishedAt: new Date(),
      winnerId: result.winnerId,
      settlementVersion: match.settlementVersion + 1,
    });
    return true;
  }

  async startOnce(matchId: string, startedAt: Date): Promise<boolean> {
    const match = this.matches.get(matchId);
    if (!match || match.status !== 'READY') {
      return false;
    }
    this.matches.set(matchId, { ...match, status: 'PLAYING', startedAt });
    return true;
  }
}

export class InMemoryGameStateStore implements GameStateStore {
  private readonly states = new Map<string, { state: GameState; expiresAt: number }>();

  async get(matchId: string): Promise<GameState | null> {
    const stored = this.states.get(matchId);
    if (!stored || stored.expiresAt <= Date.now()) {
      this.states.delete(matchId);
      return null;
    }
    return structuredClone(stored.state);
  }

  async save(matchId: string, state: GameState, ttlSeconds: number): Promise<void> {
    this.states.set(matchId, {
      state: structuredClone(state),
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async delete(matchId: string): Promise<void> {
    this.states.delete(matchId);
  }
}

export class InMemoryLeaderboardRepository implements LeaderboardRepository {
  private readonly scores = new Map<string, number>();
  private readonly settledScores = new Set<string>();

  async addScore(userId: string, score: number): Promise<void> {
    this.scores.set(userId, (this.scores.get(userId) ?? 0) + score);
  }

  async addScoreOnce(matchId: string, userId: string, score: number): Promise<void> {
    const key = `${matchId}:${userId}`;
    if (this.settledScores.has(key)) {
      return;
    }
    this.settledScores.add(key);
    await this.addScore(userId, score);
  }

  async top(limit: number): Promise<LeaderboardEntry[]> {
    return [...this.scores.entries()]
      .map(([userId, score]) => ({ userId, score }))
      .sort((first, second) => second.score - first.score)
      .slice(0, limit);
  }
}
