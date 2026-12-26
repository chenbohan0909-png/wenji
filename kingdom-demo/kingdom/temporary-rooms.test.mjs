import { test } from "node:test";
import assert from "node:assert/strict";
import { RevisionConflict, temporaryRooms } from "./temporary-rooms.mjs";
const secret = "34".repeat(32);
test("临时房间加密绑定房号，过期后旧请求不能重建", async () => {
  const cache = new Map();
  const s = temporaryRooms(cache, secret, 7200000);
  const { etag } = await s.save("A", "private");
  assert(!cache.get("A").includes("private"));
  assert.equal((await s.load("A")).data, "private");
  cache.set("B", cache.get("A"));
  await assert.rejects(s.load("B"));
  cache.delete("A");
  await assert.rejects(s.save("A", "old", etag), RevisionConflict);
});
test("同一版本的并发写入有且只有一个成功，另一端可重读并追加", async () => {
  const cache = new Map();
  const [a, b] = [0, 1].map(() => temporaryRooms(cache, secret, 7200000));
  const { etag } = await a.save("A", "initial");
  const writes = await Promise.allSettled([
    a.save("A", "1", etag),
    b.save("A", "2", etag),
    a.save("A", "3", etag),
  ]);
  assert.equal(writes.filter((s) => s.status === "fulfilled").length, 1);
  assert(
    writes
      .filter((s) => s.status === "rejected")
      .every((s) => s.reason instanceof RevisionConflict),
  );
  const win = await b.load("A");
  await a.save("A", win.data + "4", win.etag);
  assert.equal((await b.load("A")).data, win.data + "4");
});
