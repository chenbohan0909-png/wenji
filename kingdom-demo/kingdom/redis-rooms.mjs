import { randomBytes } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { roomCodec, RevisionConflict } from "./room-codec.mjs";

// First 16 base64url characters encode the 12-byte random IV. Compare and
// replace the version and its expiry in one Redis command across workers.
// Only the exact same request may acknowledge an already committed write.
const commit = `
local old = redis.call("GET", KEYS[1])
if old == ARGV[2] then return 1 end
if old then
  if string.sub(old, 1, 16) ~= ARGV[1] then return 0 end
elseif ARGV[1] ~= "" then
  return 0
end
redis.call("SET", KEYS[1], ARGV[2], "PX", ARGV[3])
return 1`;

class StorageError extends Error {
  name = "RedisRoomError";
}

export function redisRooms(env, ttlMs, request = fetch) {
  const url = env.KV_REST_API_URL,
    token = env.KV_REST_API_TOKEN;
  if (!/^https:\/\/[a-z0-9.-]+\.upstash\.io\/?$/i.test(url || "") || !token)
    throw new StorageError("Missing Redis connection");
  const prefix = "wenji:kingdom:" + (env.VERCEL_ENV || "development") + ":v1:";
  const { seal, open } = roomCodec(
    env.WENJI_ROUND_KEY,
    "kingdom-demo/redis-room-v1",
  );

  async function command(args) {
    const body = JSON.stringify(args);
    for (let attempt = 0; ; attempt++) {
      let response, reply;
      try {
        response = await request(url, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body,
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(1600),
        });
        if (response.ok) reply = await response.json();
      } catch {
        if (!attempt) continue;
        throw new StorageError("Redis connection failed");
      }
      if (!response.ok) {
        if (!attempt && response.status >= 500) continue;
        throw new StorageError("Redis HTTP " + response.status);
      }
      if (!reply || reply.error || !Object.hasOwn(reply, "result"))
        throw new StorageError("Redis command failed");
      return reply.result;
    }
  }

  async function load(path) {
    const key = prefix + path;
    const value = await command(["GET", key]);
    if (value === null) return {};
    try {
      if (typeof value !== "string") throw new Error();
      const { data } = open(key, value);
      return {
        etag: value.slice(0, 16),
        data: inflateRawSync(data).toString(),
      };
    } catch {
      throw new StorageError("Invalid room snapshot");
    }
  }
  async function save(path, data, expected) {
    const key = prefix + path;
    const value = seal(key, deflateRawSync(data), randomBytes(12));
    const result = await command([
      "EVAL",
      commit,
      "1",
      key,
      expected ?? "",
      value,
      String(ttlMs),
    ]);
    if (result === 0) throw new RevisionConflict();
    if (result !== 1) throw new StorageError("Redis write not confirmed");
    return { etag: value.slice(0, 16) };
  }
  return { load, save };
}
