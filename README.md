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
npm run db:setup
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
5. 清空棋盘后，双方收到服务端结算结果；刷新页面或短暂断线重连会自动恢复 Redis 中的对局，“同步状态”按钮可作为手动兜底。

## 棋盘规则

每局开始时由服务端生成并保存共享棋盘。每个图案在初始棋盘中恰好出现两次；生成器从空棋盘逐对放置图案并记录实际放置坐标，然后按记录倒序回放。回放的每一步都通过现有的路径校验（同图且最多两次转弯），因此初始棋盘携带一条真实合法的完整清盘序列，按该序列可以清空棋盘。

服务端不会在对局中自动洗牌，也不使用把同图对子固定相邻排列的相邻保底布局。清盘序列只用于服务端生成和验证，不发送给客户端；玩家仍可自行选择其他经服务端路径校验确认的合法对子。重连同步返回已保存的棋盘原样，成功移动只清除被选中的两个位置，不改写其他尚未消除的图案或位置。

## 胜负与积分规则

- 每次成功消除一对图案，执行操作的玩家对局得分 `+1`；非法选择不加分。
- `BOARD_CLEARED`：棋盘剩余图案为 `0` 时结束对局，得分较高者获胜；双方得分相同则平局。
- `NO_MOVES`：棋盘仍有图案但不存在任何合法消除路径时结束对局，按当前对局得分判定胜负；同分为平局。
- `DISCONNECT_TIMEOUT`：玩家断线后等待 `30` 秒；宽限期内未重连则对局中止。若恰有一名玩家在线，该玩家获胜；否则按当前对局得分判定，同分为平局。
- 结算后，Redis 排行榜为每位玩家累计其本局对局得分；胜者额外获得 `+3` 排行榜积分，平局或无胜者不加该奖励。重复结算不会重复增加排行榜积分。

## Rocky Linux 服务器部署

服务器需要安装 Docker Engine 和 Compose Plugin。项目已提供 `docker-compose.server.yml`，会把 MySQL/Redis 留在 Compose 内网，只通过前端 Nginx 暴露 `80` 端口。

```bash
mkdir -p /opt/lianliankan
cd /opt/lianliankan
git clone https://github.com/mmmlh/lianliankan.git .
cp .env.example .env
vi .env
```

将 `.env` 中的 `JWT_SECRET` 换成随机长字符串，然后启动生产 Compose：

```bash
docker compose -f docker-compose.yml -f docker-compose.server.yml up -d --build
curl http://127.0.0.1/health
```

后端容器启动时会自动执行 Prisma migration 和种子数据；首次启动或更新版本都不需要手动进入数据库。
生产 Compose 已配置 MySQL、Redis、后端和前端自动重启，并等待后端依赖健康后再启动前端代理。

浏览器访问 `http://101.43.68.231`。云平台安全组只开放 `80/tcp` 和 SSH 管理端口 `22/tcp`；不要开放 MySQL `3307` 或 Redis `6379`。更新版本时执行 `git pull` 后重新运行 `docker compose ... up -d --build`。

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
- `POST /auth/register`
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
