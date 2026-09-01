import { config } from 'dotenv';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createApp } from './shared/http/app.js';
import { loadProcessEnv } from './shared/config/env.js';
import { createPrismaClient } from './infrastructure/prisma/client.js';
import { createRedisClient } from './infrastructure/redis/client.js';
import { PrismaMatchRepository } from './infrastructure/repositories/prisma-match-repository.js';
import { PrismaUserRepository } from './infrastructure/repositories/prisma-user-repository.js';
import { RedisGameStateStore } from './infrastructure/repositories/redis-game-state-store.js';
import { RedisLeaderboardRepository } from './infrastructure/repositories/redis-leaderboard-repository.js';
import { RedisMatchmakingQueue } from './infrastructure/repositories/redis-matchmaking-queue.js';
import { RedisMatchmakingResultStore } from './infrastructure/repositories/redis-matchmaking-result-store.js';
import { RedisMatchLock } from './infrastructure/repositories/redis-match-lock.js';
import { RedisRoomRepository } from './infrastructure/repositories/redis-room-repository.js';
import { createSocketServer } from './infrastructure/socket/socket-server.js';
import { AuthService } from './modules/auth/app/auth-service.js';
import { createTokenSigner, verifyToken } from './shared/auth/jwt.js';
import { createBoard } from './modules/game/domain/board-generator.js';
import { GameSessionService } from './modules/game/app/game-session-service.js';
import { MatchmakingService } from './modules/matchmaking/app/matchmaking-service.js';
import { RoomService } from './modules/room/app/room-service.js';
import { SettlementService } from './modules/settlement/app/settlement-service.js';

config({ path: '../.env' });

const symbols = ['🍎', '🍋', '🍇', '🍉', '🍒', '🥝', '🥕', '🌽', '🍄', '⭐', '🌙', '☀️', '🌈', '🔥', '❄️', '🎈', '🎲', '🚀'];
const env = loadProcessEnv();
const prisma = createPrismaClient();
const redis = createRedisClient(env.redisUrl);
const users = new PrismaUserRepository(prisma);
const matches = new PrismaMatchRepository(prisma);
const rooms = new RedisRoomRepository(redis);
const roomService = new RoomService(rooms);
const states = new RedisGameStateStore(redis);
const leaderboard = new RedisLeaderboardRepository(redis);
const queue = new RedisMatchmakingQueue(redis);
const matchmakingResults = new RedisMatchmakingResultStore(redis);
const matchLock = new RedisMatchLock(redis);
const matchmakingJoinLock = new RedisMatchLock(redis, 30_000, 'link-duel:matchmaking:user', 'MATCHMAKING_BUSY');
const auth = new AuthService(users, createTokenSigner(env.jwtSecret));
const matchmaking = new MatchmakingService({
  queue,
  results: matchmakingResults,
  joinLock: matchmakingJoinLock,
  matches,
  rooms,
  states,
  createBoard: () => createBoard(6, symbols),
  nextId: randomUUID,
  now: () => new Date(),
});
const game = new GameSessionService({ rooms, states, matches, lock: matchLock, now: () => new Date() });
const settlement = new SettlementService({ matches, rooms, states, leaderboard, results: matchmakingResults });
const app = createApp({
  auth,
  verifyToken: (token) => verifyToken(env.jwtSecret, token),
  matchmaking,
  rooms: roomService,
  leaderboard,
  health: async () => {
    await prisma.$queryRaw`SELECT 1`;
    await redis.ping();
  },
});
const httpServer = createServer(app);
const socketServer = createSocketServer(httpServer, {
  game,
  settlement,
  verifyToken: (token) => verifyToken(env.jwtSecret, String(token)).sub,
});

httpServer.listen(env.backendPort, () => {
  console.log(`Link Duel backend listening on http://localhost:${env.backendPort}`);
});

async function shutdown(): Promise<void> {
  socketServer.close();
  await redis.quit();
  await prisma.$disconnect();
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
