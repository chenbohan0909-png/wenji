import { randomBytes } from "node:crypto";
import { RevisionConflict, roomCodec } from "./room-codec.mjs";
export { RevisionConflict };
import { setTimeout as pause } from "node:timers/promises";

// Only for short-lived demo sessions in one region. Cache eviction ends
// a session. Never merge cache state with a durable room of the same code.
export function temporaryRooms(cache, secret, ttlMs) {
  const { seal, open } = roomCodec(secret, "kingdom-demo/room-v1");
  const waiting = new Map();
  const successor = (path, etag) => path + "/next/" + (etag || "new");
  const load = async (path) => {
    let token = await cache.get(path);
    // A warm worker may still serve the preceding snapshot. Follow a
    // short-lived chain of immutable revisions instead of writing over it.
    for (let i = 0; i < 10; i++) {
      const tag = token
        ? Buffer.from(token, "base64url").subarray(0, 12).toString("hex")
        : undefined;
      const next = await cache.get(successor(path, tag));
      if (!next) break;
      token = next;
      if (i === 9) throw Error("Session revision lag");
    }
    if (token == null) return {};
    const { iv, data } = open(path, token);
    return { etag: iv.toString("hex"), data: data.toString() };
  };
  async function commit(path, data, expected) {
    // Serialize writers in the same worker. Across workers, settle concurrent
    // claims on the same revision and re-read before and after publishing.
    // This is best effort, not an atomic database transaction.
    const iv = randomBytes(12),
      etag = iv.toString("hex");
    const lock = "claim:" + successor(path, expected);
    const current = await load(path);
    if (current.etag !== expected) throw new RevisionConflict();
    await cache.set(lock, etag, { ttl: 5, name: "kingdom-claim" });
    await pause(140);
    if (
      (await cache.get(lock)) !== etag ||
      (await load(path)).etag !== expected
    )
      throw new RevisionConflict();
    const sealed = seal(path, data, iv);
    await cache.set(successor(path, expected), sealed, {
      ttl: 20,
      name: "kingdom-revision",
    });
    await cache.set(path, sealed, {
      ttl: Math.ceil(ttlMs / 1000),
      name: "kingdom-session",
    });
    // Confirmation can race a later action. Check our specific revision,
    // not the head, which may already contain that subsequent action.
    for (const delay of [0, 75, 150, 250]) {
      if (delay) await pause(delay);
      if ((await cache.get(successor(path, expected))) === sealed)
        return { etag };
    }
    throw new RevisionConflict();
  }
  async function save(path, data, expected) {
    const previous = waiting.get(path) ?? Promise.resolve();
    const pending = previous
      .catch(() => {})
      .then(() => commit(path, data, expected));
    waiting.set(path, pending);
    try {
      return await pending;
    } finally {
      if (waiting.get(path) === pending) waiting.delete(path);
    }
  }
  return { load, save };
}
