# 问迹 2.0 · 双人试玩
猫咪王国和猜人物。前端资源在 public，服务端逻辑在 kingdom 和 engine。仅用于内部测试。

## 部署与试玩

Vercel 项目根目录选 `kingdom-demo`，Node.js 24，静态文件在 `public`。大厅路径为 `/`，猫咪王国为 `/cat`，猜人物为 `/guess`。

在 Vercel Marketplace 将 Upstash for Redis 连接到 Production。设置 `KINGDOM_ROOM_STORE=redis`，由集成注入 `KV_REST_API_URL` 和 `KV_REST_API_TOKEN`。另外配置 `DEEPSEEK_API_KEY`、`WENJI_ROUND_KEY`（32 字节随机密钥，64 位十六进制）和 `TRIAL_PIN`。密钥仅放在服务端，重新部署时需沿用同一个房间密钥。变更环境变量后重新部署。

创建猫咪王国房间需输入试玩口令。同伴可凭房号加入。模型推演期间暂停其他操作，单房间限制 180 次模型任务。仅限小规模内部测试。

## 房间存储

Redis 保存经过压缩和加密的房间快照，校验版本后原子写入。每次成功保存后重新计时，两小时没有保存则自动过期。游戏进行中的在线心跳会续期，停留在结算页面只读时不会续期。服务不可用或达到额度时返回 503，不自动切换存储。旧版 `runtime` 临时缓存和 `blob` 私有存储的房间不会迁移，切换存储后需重新建房。

先在 `kingdom-demo` 下运行 `npm ci`，再在 `kingdom` 下运行 `node --test *.test.mjs`。如需验证并发、过期和回执丢失，在本机启动隔离的 Redis，将 `redis-cli` 放入 PATH，并设置 `KINGDOM_TEST_REDIS_SOCKET` 为该实例的 Unix socket 路径后再运行测试。
