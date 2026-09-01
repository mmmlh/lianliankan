# Link Duel 在线对战连连看设计

## 目标

在有限开发时间内完成一个可运行、可验证、可继续扩展的 1v1 在线连连看 MVP，完整覆盖登录、匹配、房间、实时对战、断线恢复、服务端结算和排行榜。

本项目优先证明端到端闭环真实可用，不实现复杂美术、聊天、好友、支付或高级反作弊。

## 技术选型

- 前端：Vue 3、TypeScript、Vite、Pinia、Socket.IO Client。
- 后端：Node.js、TypeScript、Express、Socket.IO。
- 持久化：MySQL、Prisma ORM。
- 临时状态与实时排名：Redis、ioredis。
- 本地环境：Docker Compose 启动 MySQL 和 Redis。

选择 Node.js 方案是为了降低配置成本，快速完成实时通信和断线重连。Express、Socket.IO、Prisma、Redis 客户端均通过明确的模块边界使用，避免把框架 API 直接扩散到游戏规则中。

## 项目结构

```text
.
├── frontend/                 # Vue 页面、状态管理和 WebSocket 客户端
├── backend/                  # HTTP API、WebSocket 适配和应用服务
│   └── src/
│       ├── modules/auth/     # 登录和当前用户
│       ├── modules/matchmaking/
│       ├── modules/room/
│       ├── modules/game/
│       ├── modules/settlement/
│       ├── infrastructure/   # Prisma、Redis、配置和日志
│       └── shared/           # 错误、鉴权、DTO 和公共类型
├── prisma/                   # schema、迁移和种子数据
├── docker-compose.yml
├── README.md
├── DESIGN.md
└── AI_USAGE.md
```

核心规则放在 `backend/src/modules/game/domain`，只依赖 TypeScript 类型和标准库。HTTP 控制器、Socket.IO 处理器、Redis 和 Prisma 都位于外层，通过接口调用领域服务。

## 核心模块职责

### 游戏引擎

游戏引擎是纯函数模块，负责：

- 生成偶数边长的棋盘，并保证图案数量成对。
- 判断两个坐标是否有效、图案是否相同、是否已消除。
- 判断两点之间是否存在最多两次转弯且只经过空格的路径。
- 根据合法操作返回新棋盘和消除结果。
- 判断棋盘是否清空。

游戏引擎不读取数据库、不读写 Redis、不发送 WebSocket 事件，也不决定积分。这样可以单独测试路径算法，并支持未来调整棋盘尺寸或规则。

### 匹配模块

匹配模块只负责两个玩家进入和离开等待队列，以及生成匹配结果。当前使用 Redis List 或 Sorted Set 实现，匹配成功后交给房间模块创建房间。未来可以加入等级、地区、模式等匹配条件，而不修改游戏引擎。

### 房间模块

房间模块管理 `roomId`、两名玩家、房间阶段和对应的 `matchId`。它不处理棋盘路径判断，只提供加入、离开、读取成员和状态变更能力。

### 对局模块

对局模块负责：

- 创建和加载对局状态。
- 校验玩家是否属于当前房间。
- 调用游戏引擎验证操作。
- 保存成功操作后的完整临时状态。
- 向房间内客户端广播状态变化。
- 响应重连请求并返回完整状态。

### 结算模块

结算模块根据服务端保存的状态计算赢家和积分，使用 `matchId` 做幂等键。只有状态从 `PLAYING` 成功变为 `FINISHED` 时才写入最终结果并更新排行榜；重复请求直接返回已有结果。

## 对局状态机

```text
WAITING -> READY -> PLAYING -> FINISHED
                          \-> ABORTED
```

- `WAITING`：房间只有一名玩家。
- `READY`：两名玩家都已进入房间并收到相同棋盘。
- `PLAYING`：双方可以提交选择和消除操作。
- `FINISHED`：服务端已完成最终结算。
- `ABORTED`：对局因超时或不可恢复异常结束。

默认胜负规则为：先清空棋盘的玩家获胜。如果棋盘没有可继续消除的组合，则比较双方已消除数量；仍相同时判为平局。断线不立即判负，保留合理重连时间，超时后才进入 `ABORTED` 或按缺席方判负。

## HTTP API

所有接口使用 `/api/v1` 前缀，返回统一结构：

```ts
type ApiResponse<T> = {
  data: T | null;
  error: { code: string; message: string } | null;
};
```

初版接口：

```text
POST /api/v1/auth/login
GET  /api/v1/me
POST /api/v1/matchmaking/join
POST /api/v1/matchmaking/leave
GET  /api/v1/rooms/:roomId/state
GET  /api/v1/leaderboard
```

应用服务通过接口隔离存储实现：

```ts
interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  verifyPassword(userId: string, password: string): Promise<boolean>;
}

interface MatchRepository {
  create(match: Match): Promise<void>;
  findById(matchId: string): Promise<Match | null>;
  finishOnce(matchId: string, result: SettlementResult): Promise<boolean>;
}

interface GameStateStore {
  get(matchId: string): Promise<GameState | null>;
  save(matchId: string, state: GameState, ttlSeconds: number): Promise<void>;
  delete(matchId: string): Promise<void>;
}

interface LeaderboardRepository {
  addScore(userId: string, score: number): Promise<void>;
  top(limit: number): Promise<LeaderboardEntry[]>;
}
```

## WebSocket 事件

客户端发送：

```text
room:ready       { roomId }
game:select      { roomId, position: { row, column } }
game:resync      { roomId }
```

服务端发送：

```text
room:matched         { roomId, matchId, opponent }
game:state           { state }
game:move-accepted   { move, stateSummary }
game:move-rejected   { code, message }
game:opponent-move   { move, stateSummary }
game:ended           { result }
presence:changed     { playerId, status }
```

客户端发送的得分、胜负、棋盘结果都不作为可信数据。服务端每次操作都基于 Redis 中的最新状态重新校验，并只广播服务端生成的结果。

## 数据设计

MySQL 最少包含以下实体：

- `User`：用户 ID、邮箱、密码哈希、昵称、创建时间。
- `Match`：对局 ID、房间 ID、状态、开始时间、结束时间、赢家、结算版本。
- `MatchPlayer`：对局 ID、用户 ID、得分、结果，`matchId + userId` 唯一。

Redis 使用固定 key 前缀，便于清理和扩展：

```text
link-duel:matchmaking:waiting
link-duel:room:{roomId}
link-duel:match:{matchId}:state
link-duel:presence:{userId}
link-duel:leaderboard:score
```

临时对局状态至少包含 `matchId`、棋盘、双方玩家、每人消除数量、当前阶段、更新时间和结算标记。Redis TTL 防止异常房间永久占用；最终结算后删除或短暂保留状态用于重连提示。

## 一致性与异常处理

- 通过用户会话或 JWT 识别用户，不能仅相信客户端传入的 `userId`。
- 访问房间、读取状态和提交操作前验证房间成员关系。
- 坐标必须在棋盘范围内，且不能操作已消除格子或不存在的房间。
- 每次选择最多保留两个坐标；第三次选择会重新开始一次选择流程。
- 后端串行处理同一对局的操作，避免两个请求同时修改同一份棋盘。
- `finishOnce` 使用数据库事务、唯一约束和状态检查保证重复结算安全。
- Redis 或数据库不可用时返回明确错误，并阻止前端继续提交旧状态。
- Socket 断线时更新在线状态并通知对手；重连后通过 `game:resync` 返回完整最新状态。

## 前端页面

初版页面保持简单：

1. 登录页：输入邮箱和密码，显示错误信息。
2. 匹配页：显示匹配中状态、取消匹配按钮和连接状态。
3. 对战页：显示自己的棋盘、对手进度、操作动态、连接状态和退出提示。
4. 结算区：显示赢家、双方分数和排行榜。

棋盘图案使用固定 Emoji 或色块，不引入美术资源。前端可以在点击时做路径预览，但实际消除以 `game:move-accepted` 为准。

## 测试策略

- 单元测试：棋盘成对生成、直线连接、一次转弯、两次转弯、超过两次转弯、路径被阻挡、边界坐标。
- 服务测试：登录、匹配、房间权限、非法坐标、跨房间操作、重复操作、伪造得分。
- 集成测试：两个客户端拿到相同棋盘、一方成功消除后另一方收到事件、结算只执行一次、排行榜更新、重连恢复。
- 启动验证：使用 Docker Compose 启动 MySQL 和 Redis，执行迁移与种子数据，使用题目提供的两个账号完成一局。

## MVP 验收标准

- 两个固定账号可以直接登录。
- 两个浏览器窗口可以匹配并进入同一房间。
- 两个窗口显示相同棋盘。
- 一方完成合法消除，另一方能看到动态和进度变化。
- 非法操作不会改变棋盘或分数。
- 对局结束后双方看到一致的结算结果，排行榜发生更新。
- 刷新或短暂断线重连后，对局能够从 Redis 恢复。
- 新环境只需按照 README 命令即可启动，且不需要手工操作数据库。

## 后续扩展边界

未来可以在不重写核心游戏引擎的情况下增加：

- 不同棋盘尺寸和图案主题。
- 再来一局和房间码。
- 观战者及只读事件流。
- 多种匹配策略。
- 对局回放和操作审计。
- 更细粒度的积分规则。

这些能力通过新增用例、Repository 方法或 WebSocket 事件实现，不把额外逻辑塞进路径算法和 Socket.IO 控制器。
