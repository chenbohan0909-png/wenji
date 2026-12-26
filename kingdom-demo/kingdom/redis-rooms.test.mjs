import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { redisRooms } from "./redis-rooms.mjs";
import { RevisionConflict } from "./room-codec.mjs";

const env = {
  KV_REST_API_URL: "https://example.upstash.io",
  KV_REST_API_TOKEN: "test-credential",
  WENJI_ROUND_KEY: "57".repeat(32),
  VERCEL_ENV: "test-" + randomUUID(),
};
const ok = (result) => Response.json({ result });

test("缺少连接配置或密钥时不切回临时存储", () => {
  for (const field of [
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
    "WENJI_ROUND_KEY",
  ])
    assert.throws(() => redisRooms({ ...env, [field]: undefined }, 7200000));
  assert.throws(() =>
    redisRooms(
      { ...env, KV_REST_API_URL: "https://example.upstash.io.invalid" },
      7200000,
    ),
  );
});

test("房间加密并绑定房号，损坏的数据不能当成空房间", async () => {
  let value = null;
  const s = redisRooms(env, 7200000, async (url, req) => {
    assert.equal(url, env.KV_REST_API_URL);
    assert.equal(req.headers.Authorization, "Bearer " + env.KV_REST_API_TOKEN);
    assert.equal(req.redirect, "error");
    assert(!req.body.includes("玩家的秘密"));
    const args = JSON.parse(req.body);
    if (args[0] === "GET") return ok(value);
    assert.equal(args[6], "7200000");
    value = args[5];
    return ok(1);
  });
  assert.deepEqual(await s.load("A"), {});
  const { etag } = await s.save("A", "玩家的秘密");
  assert.deepEqual(await s.load("A"), { etag, data: "玩家的秘密" });
  await assert.rejects(s.load("B"), /Invalid room snapshot/);
  value = "damaged";
  await assert.rejects(s.load("A"), /Invalid room snapshot/);
});

test("服务故障、限额和异常回执不泄露凭据，不伪报房间过期或成功", async () => {
  for (const request of [
    async () => {
      throw Error(env.KV_REST_API_TOKEN);
    },
    async () => new Response(env.KV_REST_API_TOKEN, { status: 429 }),
    async () => Response.json({ error: env.KV_REST_API_TOKEN }),
    async () => Response.json({}),
  ]) {
    const s = redisRooms(env, 7200000, request);
    for (const op of [() => s.load("A"), () => s.save("A", "data")])
      await assert.rejects(
        op,
        (e) =>
          e.name === "RedisRoomError" &&
          !e.message.includes(env.KV_REST_API_TOKEN),
      );
  }
  await assert.rejects(
    redisRooms(env, 7200000, async () => ok(null)).save("A", "data"),
    /not confirmed/,
  );
});

test("写入响应中断后重试同一份密文，不重复执行玩家操作", async () => {
  const requests = [];
  const s = redisRooms(env, 7200000, async (url, req) => {
    requests.push(req.body);
    if (requests.length === 1) throw Error("timeout");
    return ok(1);
  });
  await s.save("A", "一次");
  assert.equal(requests.length, 2);
  assert.equal(requests[0], requests[1]);
});

// Optional integration tests execute the production Lua script on an isolated
// Redis server over a local socket. They never access deployment credentials.
const socket = process.env.KINGDOM_TEST_REDIS_SOCKET;
const cli = promisify(execFile);
async function command(...args) {
  const { stdout } = await cli("redis-cli", ["-s", socket, "--json", ...args]);
  return JSON.parse(stdout);
}
async function local(url, req) {
  return ok(await command(...JSON.parse(req.body)));
}
test(
  "Redis 实库并发占房、同版本抢写及重读追加",
  { skip: !socket },
  async () => {
    const a = redisRooms(env, 7200000, local),
      b = redisRooms(env, 7200000, local);
    async function race(etag) {
      const writes = await Promise.allSettled([
        a.save("A", "甲", etag),
        b.save("A", "乙", etag),
      ]);
      assert.equal(writes.filter((w) => w.status === "fulfilled").length, 1);
      assert(
        writes.find((w) => w.status === "rejected").reason instanceof
          RevisionConflict,
      );
      return a.load("A");
    }
    const initial = await race();
    const win = await race(initial.etag);
    assert.notEqual(win.etag, initial.etag);
    await b.save("A", win.data + "丙", win.etag);
    assert.equal((await a.load("A")).data, win.data + "丙");
  },
);

test(
  "Redis 实库回执丢失、续期、过期和旧写入隔离",
  { skip: !socket },
  async () => {
    let key,
      lost = true;
    const s = redisRooms(env, 7200000, async (url, req) => {
      const reply = await local(url, req);
      if (lost) {
        key = JSON.parse(req.body)[3];
        lost = false;
        throw Error("response lost");
      }
      return reply;
    });
    const { etag } = await s.save("B", "initial");
    await command("PEXPIRE", key, "30000");
    await assert.rejects(s.save("B", "stale", "invalid"), RevisionConflict);
    assert((await command("PTTL", key)) <= 30000);
    const next = await s.save("B", "updated", etag);
    const remaining = await command("PTTL", key);
    assert(remaining > 7190000 && remaining <= 7200000);
    await command("PEXPIRE", key, "0");
    assert.deepEqual(await s.load("B"), {});
    await assert.rejects(s.save("B", "stale", next.etag), RevisionConflict);
    await s.save("B", "new");
    await assert.rejects(s.save("B", "stale", next.etag), RevisionConflict);
    assert.equal((await s.load("B")).data, "new");
  },
);
