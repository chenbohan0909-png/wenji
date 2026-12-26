import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";

// Only for short-lived demo sessions in one region. Cache eviction ends
// a session. Never merge cache state with a durable room of the same code.
export class RevisionConflict extends Error {}
export function temporaryRooms(cache, secret, ttlMs) {
  if (!/^[a-f0-9]{64}$/i.test(secret || "")) throw Error("Missing room key");
  const key = hkdfSync(
    "sha256",
    Buffer.from(secret, "hex"),
    Buffer.alloc(0),
    "kingdom-demo/room-v1",
    32,
  );
  const waiting = new Map();
  const load = async (path) => {
    const token = await cache.get(path);
    if (token == null) return {};
    const bytes = Buffer.from(token, "base64url");
    const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from(path));
    cipher.setAuthTag(bytes.subarray(-16));
    const data = Buffer.concat([
      cipher.update(bytes.subarray(12, -16)),
      cipher.final(),
    ]);
    return {
      etag: bytes.subarray(0, 12).toString("hex"),
      data: data.toString(),
    };
  };
  async function commit(path, data, expected) {
    // Serialize writers in the same worker. Across workers, settle concurrent
    // claims on the same revision and re-read before and after publishing.
    // This is best effort, not an atomic database transaction.
    const iv = randomBytes(12),
      etag = iv.toString("hex");
    const lock = "claim:" + path;
    const current = await load(path);
    if (current.etag !== expected) throw new RevisionConflict();
    await cache.set(lock, etag, { ttl: 5, name: "kingdom-claim" });
    await pause(55);
    if (
      (await cache.get(lock)) !== etag ||
      (await load(path)).etag !== expected
    )
      throw new RevisionConflict();
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(path));
    const token = Buffer.concat([
      iv,
      cipher.update(data),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
    await cache.set(path, token.toString("base64url"), {
      ttl: Math.ceil(ttlMs / 1000),
      name: "kingdom-session",
    });
    if ((await load(path)).etag !== etag) throw new RevisionConflict();
    return { etag };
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
