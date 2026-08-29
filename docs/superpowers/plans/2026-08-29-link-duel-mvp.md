# Link Duel MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a locally runnable 1v1 online Link Duel game that covers login, matching, shared board, authoritative move validation, realtime synchronization, reconnect recovery, settlement, and leaderboard.

**Architecture:** Use a single repository with independent `frontend` and `backend` applications. Keep the link-path rules as pure functions in the backend domain layer; application services depend on repository interfaces, while Prisma/MySQL and Redis are infrastructure adapters. REST handles authentication, matching, room state, and leaderboard queries; Socket.IO handles room events and game moves.

**Tech Stack:** Vue 3, TypeScript, Vite, Pinia, Socket.IO Client, Node.js, Express, Socket.IO, Prisma, MySQL, Redis, ioredis, Vitest, Supertest, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-08-28-link-duel-design.md`

## Global Constraints

- Frontend uses Vue 3 and TypeScript.
- Backend uses Node.js, TypeScript, Express, and Socket.IO.
- MySQL stores users and final match results.
- Redis stores matchmaking, room/session state, presence, reconnect state, and leaderboard scores.
- Server validates every move and calculates the final result; client-submitted score and winner data are never trusted.
- Use `/api/v1` for HTTP endpoints and keep WebSocket event names from the approved design.
- Every behavior implementation follows RED → GREEN → REFACTOR; no production behavior code is written before its test has failed for the expected reason.
- Local verification is the release gate: automated tests, type checks, Docker health checks, and a two-browser manual match must pass before pushing a milestone.
- Do not commit `.env`, passwords, production keys, `node_modules`, build output, coverage output, or temporary PDF files.

## Priority Order

| Priority | Deliverable | Reason |
| --- | --- | --- |
| P0 | Game engine, auth, matchmaking, room, server-authoritative move, settlement | These are required for a real playable loop. |
| P1 | Redis persistence, reconnect/resync, idempotent settlement, leaderboard, integration tests | These prove the backend is reliable and satisfy the explicit storage requirements. |
| P2 | Polished frontend states, README/DESIGN/AI_USAGE, recording checklist, optional deployment notes | These improve reviewability after the core loop is stable. |

## Local Test Gates

Run the narrowest command after each task, then run the broader gate before committing:

```text
npm run test:backend -- --run
npm run test:frontend -- --run
npm run typecheck
docker compose up -d mysql redis
npm run db:migrate
npm run db:seed
npm run test:integration -- --run
npm run build
```

The final local gate must also open two browser windows, log in as `player_a@example.com` and `player_b@example.com`, match them, perform a legal move, observe the opponent event, finish the game, and verify the leaderboard changes.

## Execution Notes

- 2026-08-29: Task 0 shell and Task 1 game engine are implemented locally.
- 2026-08-29: Backend tests pass with 11 tests, frontend shell test passes, type checks pass, and both packages build successfully.
- 2026-08-29: Docker health verification is pending because the local Docker Desktop Linux engine is not running; application code is not blocked for unit-test work.

## File Map

```text
backend/src/shared/              # config, errors, auth middleware, API response types
backend/src/modules/auth/        # login application service and HTTP controller
backend/src/modules/matchmaking/ # queue service and match creation
backend/src/modules/room/        # room membership and room state
backend/src/modules/game/domain/ # pure board and path rules
backend/src/modules/game/app/    # state loading, move validation, event payloads
backend/src/modules/settlement/  # winner, score, and idempotent finalization
backend/src/infrastructure/      # Prisma, Redis, repositories, server bootstrap
backend/tests/                   # unit, service, and integration tests
frontend/src/                    # pages, stores, API client, Socket.IO client
frontend/tests/                  # component and store tests
prisma/                          # schema, migration, seed
```

## Task 0: Establish the Testable Project Shell (P0)

**Files:**
- Create: `package.json`, `tsconfig.json`, `.env.example`, `docker-compose.yml`
- Create: `backend/package.json`, `backend/tsconfig.json`, `backend/vitest.config.ts`
- Create: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/vitest.config.ts`
- Create: `backend/src/shared/config/env.ts`
- Modify: `.gitignore`

**Interfaces:**
- Produces root scripts named `test:backend`, `test:frontend`, `typecheck`, `build`, `db:migrate`, and `db:seed`.
- Produces environment variables `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `BACKEND_PORT`, and `VITE_API_BASE_URL`.

- [x] **Step 1: Create package and test configuration without application behavior.**

Use npm workspaces so the root commands can run backend and frontend checks consistently. Configure Vitest for both packages and TypeScript strict mode.

- [x] **Step 2: Add Docker Compose services and health checks.**

Expose MySQL on `3306` and Redis on `6379`, use named volumes, and define health checks so later integration tests can distinguish a stopped dependency from an application failure.

- [x] **Step 3: Add environment validation tests.**

Create `backend/tests/shared/env.test.ts` and assert that missing `DATABASE_URL`, `REDIS_URL`, or `JWT_SECRET` produces a named configuration error, while a complete environment parses to typed values.

- [x] **Step 4: Run the shell checks locally.**

Run `npm install`, `npm run test:backend -- --run`, `npm run test:frontend -- --run`, and `npm run typecheck`. The environment test must initially fail before `env.ts` is implemented, then pass after the minimal parser is added.

- [x] **Step 5: Commit the project shell.**

```text
git add package.json tsconfig.json .env.example docker-compose.yml backend frontend .gitignore
git commit -m "chore: scaffold testable monorepo"
git push
```

## Task 1: Implement and Prove the Link Game Engine (P0)

**Files:**
- Create: `backend/src/modules/game/domain/types.ts`
- Create: `backend/src/modules/game/domain/board-generator.ts`
- Create: `backend/src/modules/game/domain/path-validator.ts`
- Create: `backend/src/modules/game/domain/game-engine.ts`
- Create: `backend/tests/game/board-generator.test.ts`
- Create: `backend/tests/game/path-validator.test.ts`
- Create: `backend/tests/game/game-engine.test.ts`

**Interfaces:**
- `type Position = { row: number; column: number }`
- `type Board = { size: number; cells: Array<string | null>[] }`
- `function canConnect(board: Board, first: Position, second: Position): boolean`
- `function applyMove(board: Board, first: Position, second: Position): { board: Board; turns: number } | null`
- `function createBoard(size: number, symbols: string[], random?: () => number): Board`

The board uses zero-based positions. The path algorithm adds one empty virtual border around the board, permits at most two turns, and treats only `null` cells as passable between the selected endpoints.

- [x] **Step 1: Write failing board-generation tests.**

Cover an even `6 × 6` board, paired symbol counts, deterministic output with an injected random function, and rejection of odd sizes or insufficient symbols.

- [x] **Step 2: Run only the board tests and verify the expected failure.**

Run `npm run test:backend -- tests/game/board-generator.test.ts --run`. The failure must identify the missing `createBoard` behavior rather than a test setup error.

- [x] **Step 3: Implement the minimum board generator.**

Create shuffled symbol pairs, fill the requested cells, and preserve the injected random function for deterministic tests.

- [x] **Step 4: Write failing path tests.**

Cover same-row straight links, same-column links, one-turn links, two-turn links, blocked routes, more-than-two-turn routes, identical positions, mismatched symbols, removed cells, and routes that use the virtual outer border.

- [x] **Step 5: Implement and verify the path validator.**

Use breadth-first exploration over `(row, column, direction, turns)` with a visited state that includes direction and turn count. Return the path result only when the endpoints contain the same non-null symbol.

- [x] **Step 6: Write failing move-application tests and implement them.**

Assert that a legal pair becomes `null`, an illegal pair leaves the board unchanged, and the returned turn count is available for the animation layer.

- [x] **Step 7: Run all backend unit tests and commit.**

```text
npm run test:backend -- tests/game --run
git add backend/src/modules/game backend/tests/game
git commit -m "feat: add tested link game engine"
git push
```

## Task 2: Add MySQL Schema, Redis Adapters, and Repository Contracts (P0/P1)

**Files:**
- Create: `prisma/schema.prisma`, `prisma/seed.ts`
- Create: `backend/src/infrastructure/prisma/client.ts`
- Create: `backend/src/infrastructure/redis/client.ts`
- Create: `backend/src/modules/auth/domain/user.ts`
- Create: `backend/src/modules/matchmaking/domain/match.ts`
- Create: `backend/src/modules/game/domain/game-state.ts`
- Create: `backend/src/modules/settlement/domain/settlement.ts`
- Create: `backend/src/modules/*/ports/*.ts`
- Create: `backend/src/infrastructure/repositories/*.ts`
- Create: `backend/tests/infrastructure/repositories.test.ts`

**Interfaces:**
- `UserRepository.findByEmail(email: string): Promise<User | null>`
- `MatchRepository.create(match: Match): Promise<void>`
- `MatchRepository.findById(matchId: string): Promise<Match | null>`
- `MatchRepository.finishOnce(matchId: string, result: SettlementResult): Promise<boolean>`
- `GameStateStore.get(matchId: string): Promise<GameState | null>`
- `GameStateStore.save(matchId: string, state: GameState, ttlSeconds: number): Promise<void>`
- `GameStateStore.delete(matchId: string): Promise<void>`
- `LeaderboardRepository.addScore(userId: string, score: number): Promise<void>`
- `LeaderboardRepository.top(limit: number): Promise<LeaderboardEntry[]>`

- [ ] **Step 1: Write repository contract tests against in-memory test adapters.**

Assert user lookup, game state round-tripping, TTL input, leaderboard ordering, and `finishOnce` returning `true` only once for a match ID.

- [ ] **Step 2: Run the contract tests and confirm they fail for missing adapters.**

Run `npm run test:backend -- tests/infrastructure/repositories.test.ts --run`.

- [ ] **Step 3: Define domain types and ports.**

Keep ports independent from Prisma and ioredis. Define explicit match states `WAITING`, `READY`, `PLAYING`, `FINISHED`, and `ABORTED`.

- [ ] **Step 4: Define Prisma entities and seed data.**

Create `User`, `Match`, and `MatchPlayer` models. Add unique constraints for user email, match ID, and `(matchId, userId)`. Seed the two required accounts with bcrypt password hashes and deterministic display names.

- [ ] **Step 5: Implement Redis and Prisma adapters.**

Use JSON serialization for the Redis game state, `EXPIRE` on every save, a sorted set for leaderboard scores, and a Prisma transaction with a match-state check for final settlement.

- [ ] **Step 6: Start dependencies and verify migrations and seed.**

Run `docker compose up -d mysql redis`, `npm run db:migrate`, and `npm run db:seed`; verify both test accounts exist without manual SQL.

- [ ] **Step 7: Run contract tests and commit.**

```text
npm run test:backend -- tests/infrastructure --run
npm run typecheck
git add prisma backend/src/infrastructure backend/src/modules
git commit -m "feat: add persistence ports and adapters"
git push
```

## Task 3: Implement Authentication, Matchmaking, and Room Services (P0)

**Files:**
- Create: `backend/src/modules/auth/app/auth-service.ts`, `backend/src/modules/auth/http/auth-controller.ts`
- Create: `backend/src/modules/matchmaking/app/matchmaking-service.ts`
- Create: `backend/src/modules/room/app/room-service.ts`
- Create: `backend/src/shared/http/app.ts`, `backend/src/shared/http/api-response.ts`
- Create: `backend/src/shared/auth/jwt.ts`, `backend/src/shared/auth/auth-middleware.ts`
- Create: `backend/tests/auth/auth-service.test.ts`
- Create: `backend/tests/matchmaking/matchmaking-service.test.ts`
- Create: `backend/tests/http/auth-and-matchmaking.test.ts`

**Interfaces:**
- `AuthService.login(email: string, password: string): Promise<LoginResult>`
- `MatchmakingService.join(userId: string): Promise<{ status: "waiting" | "matched"; roomId?: string; matchId?: string }>`
- `MatchmakingService.leave(userId: string): Promise<void>`
- `RoomService.getState(roomId: string, userId: string): Promise<RoomState>`

HTTP routes:

```text
POST /api/v1/auth/login
GET  /api/v1/me
POST /api/v1/matchmaking/join
POST /api/v1/matchmaking/leave
GET  /api/v1/rooms/:roomId/state
```

- [ ] **Step 1: Write failing auth tests.**

Cover successful login for each seed account, invalid password rejection, unknown email rejection, and JWT payload containing only the user ID and display name.

- [ ] **Step 2: Run auth tests and verify the expected failure.**

Run `npm run test:backend -- tests/auth --run`.

- [ ] **Step 3: Implement authentication minimally.**

Use bcrypt comparison and a signed JWT. Return a uniform `{ data, error }` response and map invalid credentials to `AUTH_INVALID_CREDENTIALS`.

- [ ] **Step 4: Write failing matchmaking and room tests.**

Cover first player waiting, second player receiving the same room/match IDs, a player leaving the queue, room membership rejection, and room state access by a non-member.

- [ ] **Step 5: Implement queue locking, room creation, and HTTP routes.**

Protect the Redis queue mutation with a short-lived lock key. When two users match, create one room, generate one board, save one `GameState`, and return the same identifiers to both users.

- [ ] **Step 6: Run service and HTTP tests, then commit.**

```text
npm run test:backend -- tests/auth tests/matchmaking tests/http --run
npm run typecheck
git add backend/src backend/tests
git commit -m "feat: add auth matchmaking and rooms"
git push
```

## Task 4: Add Authoritative Game Moves and Settlement (P0)

**Files:**
- Create: `backend/src/modules/game/app/game-session-service.ts`
- Create: `backend/src/modules/game/app/game-events.ts`
- Create: `backend/src/modules/settlement/app/settlement-service.ts`
- Create: `backend/src/modules/settlement/app/scoring-policy.ts`
- Create: `backend/tests/game/game-session-service.test.ts`
- Create: `backend/tests/settlement/settlement-service.test.ts`

**Interfaces:**
- `GameSessionService.select(userId: string, roomId: string, position: Position): Promise<SelectResult>`
- `GameSessionService.resync(userId: string, roomId: string): Promise<GameStateView>`
- `SettlementService.finish(matchId: string, reason: FinishReason): Promise<SettlementResult>`

`SelectResult` must distinguish `selection-updated`, `move-accepted`, and `move-rejected` so the frontend can render the same protocol for a first click, a second click, and an invalid move.

- [ ] **Step 1: Write failing session tests.**

Cover selection ownership, maximum two selected cells, legal move removal, illegal move rejection, no client-supplied score field, already-removed cells, cross-room access, and persisted state after an accepted move.

- [ ] **Step 2: Run the session tests and verify the expected failure.**

Run `npm run test:backend -- tests/game/game-session-service.test.ts --run`.

- [ ] **Step 3: Implement server-authoritative session logic.**

Load the latest Redis state, validate membership and positions, call the pure game engine, update only server-owned scores, save the new state, and return an event-safe view that excludes internal fields.

- [ ] **Step 4: Write failing settlement tests.**

Cover first player clearing the board, score comparison when no moves remain, a draw, and repeated `finish` calls returning the same stored result without adding points twice.

- [ ] **Step 5: Implement scoring and idempotent settlement.**

Use one transaction for final MySQL rows and a guarded Redis leaderboard update. Make `matchId` the idempotency key and transition the match only from `PLAYING` to `FINISHED`.

- [ ] **Step 6: Run P0 backend tests and commit.**

```text
npm run test:backend -- tests/game tests/settlement --run
npm run typecheck
git add backend/src/modules/game backend/src/modules/settlement backend/tests
git commit -m "feat: enforce server game rules and settlement"
git push
```

## Task 5: Wire Socket.IO Realtime Events and Reconnect (P1)

**Files:**
- Create: `backend/src/infrastructure/socket/socket-server.ts`
- Create: `backend/src/infrastructure/socket/socket-auth.ts`
- Create: `backend/src/infrastructure/socket/room-events.ts`
- Create: `backend/tests/socket/realtime-game.test.ts`
- Create: `backend/tests/socket/reconnect.test.ts`

**Interfaces:**
- Client events: `room:ready`, `game:select`, `game:resync`
- Server events: `room:matched`, `game:state`, `game:move-accepted`, `game:move-rejected`, `game:opponent-move`, `game:ended`, `presence:changed`

- [ ] **Step 1: Write failing Socket.IO integration tests.**

Start the test server with two Socket.IO clients, authenticate both, join the same room, assert both receive the same initial state, and assert a legal move from one client produces an opponent event for the other.

- [ ] **Step 2: Run the socket tests and verify the expected failure.**

Run `npm run test:backend -- tests/socket/realtime-game.test.ts --run`.

- [ ] **Step 3: Implement socket authentication and room binding.**

Derive the user from the JWT handshake, verify the room membership before joining a Socket.IO room, and never use a client-provided user ID as identity.

- [ ] **Step 4: Implement event handlers and broadcasts.**

Route `game:select` to `GameSessionService`, broadcast accepted moves only from server results, send rejection codes to the requesting socket, and broadcast `game:ended` once.

- [ ] **Step 5: Write and implement reconnect tests.**

Disconnect one client during `PLAYING`, keep the Redis state alive, reconnect with the same JWT, send `game:resync`, and assert the returned board and scores match the remaining client.

- [ ] **Step 6: Run socket, integration, and type checks, then commit.**

```text
npm run test:backend -- tests/socket --run
npm run test:integration -- --run
npm run typecheck
git add backend/src/infrastructure/socket backend/tests/socket
git commit -m "feat: add realtime rooms and reconnect"
git push
```

## Task 6: Build the Vue Client Around the Stable Protocol (P0/P2)

**Files:**
- Create: `frontend/src/router.ts`
- Create: `frontend/src/api/http-client.ts`, `frontend/src/api/auth-api.ts`, `frontend/src/api/game-api.ts`
- Create: `frontend/src/stores/auth-store.ts`, `frontend/src/stores/match-store.ts`, `frontend/src/stores/game-store.ts`
- Create: `frontend/src/realtime/socket-client.ts`
- Create: `frontend/src/views/LoginView.vue`, `frontend/src/views/MatchmakingView.vue`, `frontend/src/views/GameView.vue`
- Create: `frontend/src/components/GameBoard.vue`, `frontend/src/components/OpponentProgress.vue`, `frontend/src/components/ConnectionBanner.vue`, `frontend/src/components/ResultPanel.vue`
- Create: `frontend/src/styles.css`
- Create: `frontend/tests/stores/game-store.test.ts`, `frontend/tests/components/GameBoard.test.ts`

**Interfaces:**
- `AuthStore.login(email: string, password: string): Promise<void>`
- `MatchStore.join(): Promise<void>`
- `GameStore.select(position: Position): void`
- `GameStore.resync(): void`

- [ ] **Step 1: Write failing store and board interaction tests.**

Cover login state, loading/error state, selected-cell state, accepted move updates, rejected move feedback, opponent progress updates, and connection-loss banner state.

- [ ] **Step 2: Run frontend tests and verify the expected failure.**

Run `npm run test:frontend -- --run`.

- [ ] **Step 3: Implement API and Pinia stores.**

Use the server event payloads as the source of truth. Keep local path preview optional and never mutate the authoritative board on a local-only prediction.

- [ ] **Step 4: Implement the four MVP views and components.**

Provide clear loading, error, waiting, playing, disconnected, and finished states. Use Emoji or colored tiles and show the opponent’s removed count without adding unrelated game features.

- [ ] **Step 5: Run frontend tests, type checks, and production build.**

```text
npm run test:frontend -- --run
npm run typecheck
npm run build
git add frontend
git commit -m "feat: add playable Vue client"
git push
```

## Task 7: Add End-to-End Verification and Delivery Documents (P1/P2)

**Files:**
- Create or modify: `README.md`
- Create: `DESIGN.md`, `AI_USAGE.md`
- Create: `backend/tests/integration/full-match.test.ts`
- Create: `frontend/tests/e2e/full-match.spec.ts`
- Modify: `docker-compose.yml`, `.env.example` if startup validation finds missing values

- [ ] **Step 1: Write the full-match integration test.**

Exercise login, matching, same-board assertion, one legal move, illegal move rejection, final settlement, duplicate settlement, and leaderboard ordering through real application boundaries.

- [ ] **Step 2: Run the integration test against Docker dependencies.**

Run `docker compose up -d mysql redis`, `npm run db:migrate`, `npm run db:seed`, and `npm run test:integration -- --run`. Fix only failures caused by this project; record unavailable external dependencies explicitly.

- [ ] **Step 3: Add the browser smoke test.**

Use two isolated browser contexts, log in with the two seeded accounts, join matchmaking, wait for `room:matched`, perform a legal move, assert the second context sees the move, and verify the result panel and leaderboard.

- [ ] **Step 4: Write copyable README commands.**

Document prerequisites, `.env` creation, Docker startup, dependency installation, migration, seeding, backend startup, frontend startup, test commands, the two test accounts, and the exact manual two-window demonstration sequence.

- [ ] **Step 5: Write DESIGN.md and AI_USAGE.md.**

Copy the approved architecture into root-level `DESIGN.md`, describe Redis/MySQL responsibilities and state transitions, and record the actual tools, design decisions, and one problem personally verified during development.

- [ ] **Step 6: Run the final local release gate.**

```text
docker compose up -d mysql redis
npm install
npm run db:migrate
npm run db:seed
npm run test:backend -- --run
npm run test:frontend -- --run
npm run test:integration -- --run
npm run typecheck
npm run build
```

Then complete the two-window manual match and capture the 3–5 minute recording checklist before committing.

- [ ] **Step 7: Commit the delivery package and push.**

```text
git add README.md DESIGN.md AI_USAGE.md backend frontend prisma docker-compose.yml .env.example
git commit -m "docs: complete local runbook and delivery checks"
git push
```

## Completion Criteria

The MVP is ready for review only when all of the following are true:

- The automated backend and frontend tests pass locally.
- TypeScript compilation and production builds pass.
- Docker Compose starts healthy MySQL and Redis.
- Seeded accounts can log in without manual database work.
- Two browser windows enter the same room and receive the same board.
- A legal server-validated move synchronizes to the opponent.
- Illegal, duplicate, cross-room, and client-score-forgery attempts are rejected.
- Disconnect and reconnect restore an unfinished game from Redis.
- Settlement is recorded once in MySQL and leaderboard scores update once.
- README, DESIGN.md, and AI_USAGE.md are complete and the recording clearly shows the required flow.
