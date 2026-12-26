import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";

// Exercise the actual HTTP handler, including the first sync after a world
// starts. The test runs in its own process and never calls a remote service.
test("双人房间从准备、快速开局到探索，双方轮询与行动保持同步", async (t) => {
  Object.assign(process.env, {
    KINGDOM_ROOM_STORE: "redis",
    KV_REST_API_URL: "https://example.upstash.io",
    KV_REST_API_TOKEN: "test",
    WENJI_ROUND_KEY: randomBytes(32).toString("hex"),
    TRIAL_PIN: randomUUID(),
  });
  const records = new Map();
  let commits = 0;
  t.mock.method(globalThis, "fetch", async (url, req) => {
    assert.equal(url, process.env.KV_REST_API_URL);
    const args = JSON.parse(req.body);
    if (args[0] === "GET")
      return Response.json({ result: records.get(args[1]) ?? null });
    assert.equal(args[0], "EVAL");
    const [key, expected, value] = args.slice(3);
    if ((records.get(key)?.slice(0, 16) ?? "") !== expected)
      return Response.json({ result: 0 });
    records.set(key, value);
    commits++;
    return Response.json({ result: 1 });
  });
  const { default: handler } = await import("../api/room.mjs");
  const keys = [0, 1].map(() => randomBytes(16).toString("hex"));
  let id;
  async function call(i, op = "sync", arg) {
    let result;
    const res = {
      setHeader() {},
      end(text) {
        result = JSON.parse(text);
      },
    };
    await handler(
      {
        url: "/api/room",
        method: "POST",
        headers: {
          host: "test.local",
          origin: "https://test.local",
          "content-type": "application/json",
        },
        body: {
          id,
          key: keys[i],
          op,
          arg,
          uid: randomUUID(),
          round: 1,
          epoch: 0,
          pass: process.env.TRIAL_PIN,
        },
      },
      res,
    );
    assert.equal(res.statusCode, 200, result?.error);
    return result;
  }
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  id = (await call(0, "create", { name: "猫球", avatar: 0 })).id;
  await call(1, "join", { name: "米米", avatar: 1 });
  await call(0, "quick");
  await Promise.all([call(0, "ready"), call(1, "ready")]);
  const before = commits;
  for (const i of [0, 1]) assert.equal((await call(i)).phase, "探索");
  assert.equal(commits, before);
  await call(0, "inspect");
  assert.equal((await call(1)).phase, "探索");
  await call(0, "move", 1);
  assert.equal((await call(1)).players[0].pos, 1);
  assert.equal(records.size, 1);

  // Seat 1's final sync arrives just before the write interval elapses.
  // Seat 0 should see ten uninterrupted seconds before a real disconnect.
  now += 2999;
  await call(1);
  for (const ms of [4000, 4000, 1999]) {
    now += ms;
    assert.equal((await call(0)).offline, null);
  }
  now += 2;
  assert.equal((await call(0)).offline, 60);
  await call(1);
  assert.equal((await call(0)).offline, null);
  assert.equal((await call(1)).players[0].pos, 1);
});
