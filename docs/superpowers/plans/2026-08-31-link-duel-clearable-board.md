# Link Duel 可清盘棋盘 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让服务端生成的 6×6/8×8 棋盘携带一条真实合法的完整清盘顺序，并移除会改变对局棋盘的自动洗牌。

**Architecture:** 棋盘生成器从空棋盘开始逐对放置图案，同时记录每对坐标；最终棋盘按记录倒序回放即可清空，因为每一步回放时棋盘状态正好等于该对子放置前的状态。生成器只返回通过回放验证的棋盘，不使用固定相邻保底。运行时服务保留路径校验和服务端权威状态，不再在移动或重连时改写棋盘。

**Tech Stack:** TypeScript, Node.js, Vitest, Vue/Socket.IO existing game flow.

**Spec:** `docs/superpowers/specs/2026-08-31-link-duel-clearable-board-design.md`

## Global Constraints

- 每个图案在一局中恰好出现两次。
- 合法连接路径最多两次转弯，继续使用现有 `canConnect`。
- 不自动洗牌，不使用相邻排列保底。
- 棋盘由服务端生成、校验和广播；客户端不决定棋盘或结果。
- 只修改棋盘生成、死局处理和相关测试/文档，不改变匹配、实时同步、重连和结算协议。

---

### Task 1: 重写可清盘棋盘生成器

**Files:**
- Modify: `backend/src/modules/game/domain/board-generator.ts`
- Test: `backend/tests/game/board-generator.test.ts`

**Interfaces:**
- Preserve `createBoard(size, symbols, random): Board`.
- Preserve `hasLegalMove(board): boolean` as a read-only detector.
- Remove `reshuffleBoard` from production exports.

- [ ] **Step 1: Replace tests for the old fallback behavior**

保留尺寸、图案计数和确定性测试；新增固定种子下 6×6 与 8×8 的多局生成测试，使用生成器暴露的清盘验证辅助或独立回放逻辑确认每一步 `canConnect` 后都能移除；删除“死局会被 reshuffle 修复”的断言，改为断言生成器不产生固定相邻保底布局。

- [ ] **Step 2: Run the focused tests and verify the new expectations fail**

Run: `npm --workspace backend test -- board-generator.test.ts`

Expected: the removed `reshuffleBoard` expectation or new clearability assertions fail against the current implementation.

- [ ] **Step 3: Implement forward construction with a recorded reverse solution**

在 `board-generator.ts` 中保留 `allPositions`、`emptyBoard` 和随机洗牌工具；将构造逻辑改为返回 `{ board, solution }` 的内部结果。每次从未占用位置中随机尝试两个坐标，把同一图案临时放入后调用 `canConnect`；除最后一对外优先拒绝上下左右相邻，避免机械相邻对子。成功后记录坐标并从剩余位置删除。完成后按 `solution` 倒序复制棋盘并逐步调用 `canConnect`、清空两格，只有完整清空才接受。

删除 `adjacentFallbackBoard` 和 `reshuffleBoard`。如果一次候选构造失败，使用有限次数重新构造；耗尽时抛出明确错误，不能返回未验证棋盘。

- [ ] **Step 4: Run focused tests and inspect output**

Run: `npm --workspace backend test -- board-generator.test.ts`

Expected: all board generator tests pass, including 6×6/8×8 complete reverse replay and deterministic generation.

- [ ] **Step 5: Commit the generator change**

```bash
git add backend/src/modules/game/domain/board-generator.ts backend/tests/game/board-generator.test.ts
git commit -m "fix: generate replayable clearable boards"
```

### Task 2: 移除服务层自动洗牌

**Files:**
- Modify: `backend/src/modules/game/app/game-session-service.ts`
- Test: `backend/tests/game-session/game-session-service.test.ts`

**Interfaces:**
- Preserve `GameSessionService.ready`, `resync`, and `select` signatures.
- `resync` returns the persisted board unchanged.
- A successful `select` persists and returns only the board produced by `applyMove`.

- [ ] **Step 1: Change service tests to protect board identity**

删除“resync 修复死局”测试；新增测试：重连同步返回一个没有合法移动的已持久化棋盘时，棋盘矩阵完全不变；成功移动后，服务只清除所选两个位置，不重排其他图案。

- [ ] **Step 2: Run the focused service tests and verify the old behavior fails**

Run: `npm --workspace backend test -- game-session-service.test.ts`

Expected: the old resync auto-repair test fails or is removed, demonstrating the test now protects the new rule.

- [ ] **Step 3: Remove reshuffle imports and branches**

从 `game-session-service.ts` 删除 `hasLegalMove`/`reshuffleBoard` 的运行时导入和 `resync`、`select` 中的自动重排分支；保留状态保存、得分、锁和路径校验逻辑。

- [ ] **Step 4: Run focused service and socket tests**

Run: `npm --workspace backend test -- game-session-service.test.ts realtime-game.test.ts`

Expected: service and realtime synchronization tests pass with unchanged persisted board positions.

- [ ] **Step 5: Commit the service change**

```bash
git add backend/src/modules/game/app/game-session-service.ts backend/tests/game-session/game-session-service.test.ts
git commit -m "fix: keep server board stable during play"
```

### Task 3: 全量验证并同步文档

**Files:**
- Modify: `README.md`
- Modify: `DESIGN.md`
- Test: `backend/tests/game/board-generator.test.ts`, `backend/tests/game-session/game-session-service.test.ts`, `backend/tests/socket/realtime-game.test.ts`

- [ ] **Step 1: Document the actual clearability rule**

在 README 和 DESIGN 中说明：初始棋盘按服务端保存的合法序列可清盘；不自动洗牌；玩家若选择其他合法对子，题目允许的自定义规则仍由当前服务端路径校验处理，不伪造棋盘变化。

- [ ] **Step 2: Run all backend tests**

Run: `npm run test:backend -- --run`

Expected: zero failed tests.

- [ ] **Step 3: Run typecheck and production builds**

Run: `npm run typecheck; npm run build`

Expected: backend/frontend typecheck and builds exit with code 0.

- [ ] **Step 4: Review the final diff**

Run: `git diff --check; git status --short; git diff --stat`

Expected: no whitespace errors; only the approved algorithm, service tests, documentation, and plan/spec files are changed.

- [ ] **Step 5: Commit documentation and final verification changes**

```bash
git add README.md DESIGN.md docs/superpowers/specs/2026-08-31-link-duel-clearable-board-design.md docs/superpowers/plans/2026-08-31-link-duel-clearable-board.md
git commit -m "docs: document clearable board rules"
```
