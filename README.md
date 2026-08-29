# Link Duel（在线对战连连看）

一个可本地运行的 1v1 在线连连看 MVP。服务端负责匹配、棋盘状态、路径校验、得分和结算，前端只展示服务端确认的结果。

## 技术栈

- 前端：Vue 3、TypeScript、Vite、Pinia、Socket.IO Client
- 后端：Node.js、Express、Socket.IO、TypeScript
- 数据：Prisma + MySQL 保存用户和最终对局，Redis 保存匹配、房间、对局临时状态和排行榜
- 测试：Vitest、Supertest、Vue Test Utils

## 本地启动

环境要求：Node.js 20+、npm 10+、Docker Desktop。

```powershell
Copy-Item .env.example .env
npm install
docker compose up -d mysql redis
docker compose exec -T mysql mysql -uroot -proot-linkduel -e "CREATE DATABASE IF NOT EXISTS prisma_migrate_shadow;"
npm run db:migrate -- --name init
npm run db:seed
```

分别打开两个 PowerShell：

```powershell
npm run dev:backend
npm run dev:frontend
```

浏览器访问 `http://localhost:5173`。种子账号如下：

| 账号 | 密码 |
| --- | --- |
| `player_a@example.com` | `Test123456!` |
| `player_b@example.com` | `Test123456!` |

## 手动演示

1. 打开两个浏览器窗口，分别登录两个种子账号。
2. 点击“开始匹配”，等待双方进入同一房间。
3. 确认两个窗口棋盘图案和房间状态一致。
4. 在一个窗口点击一对可连接的相同图案，另一窗口应看到对手进度变化。
5. 清空棋盘后，双方收到服务端结算结果；刷新或短暂断线后点击“同步状态”可恢复 Redis 中的对局。

## 测试与构建

```powershell
npm run test:backend -- --run
npm run test:frontend -- --run
npm run typecheck
npm run build
```

本项目将容器 MySQL 映射到宿主机 `3307`，避免与 Windows 上常见的 MySQL 服务占用 `3306` 冲突。若 Docker Desktop 未启动，MySQL/Redis 健康检查和数据库迁移无法执行，但纯领域、服务、HTTP、Socket 和前端测试仍可运行。

## 接口概要

HTTP 使用 `/api/v1` 前缀：

- `POST /auth/login`
- `POST /matchmaking/join`
- `GET /matchmaking/status`
- `POST /matchmaking/leave`
- `GET /rooms/:roomId/state`
- `GET /leaderboard`

Socket.IO 事件包括 `room:ready`、`game:select`、`game:resync`，服务端发送 `game:state`、`game:move-accepted`、`game:move-rejected`、`game:opponent-move` 和 `game:ended`。

## 目录

```text
frontend/                   Vue 页面、Pinia store 和 Socket 客户端
backend/src/modules/game/   纯游戏规则和服务端对局状态
backend/src/modules/auth/   登录和 JWT
backend/src/modules/matchmaking/ 匹配接口与服务
backend/src/modules/settlement/ 结算和排行榜积分
backend/src/infrastructure/ Redis、Prisma、HTTP、Socket 适配器
prisma/                     数据模型和种子数据
docs/superpowers/           设计与执行计划
```

详细架构见 [DESIGN.md](DESIGN.md)，开发过程记录见 [AI_USAGE.md](AI_USAGE.md)。
