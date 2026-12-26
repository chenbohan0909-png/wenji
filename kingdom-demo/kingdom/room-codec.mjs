import { createCipheriv, createDecipheriv, hkdfSync } from "node:crypto";

export class RevisionConflict extends Error {}

// Bind each authenticated snapshot to its storage key. Different stores
// derive independent keys, even when they share the same deployment secret.
export function roomCodec(secret, domain) {
  if (!/^[a-f0-9]{64}$/i.test(secret || "")) throw Error("Missing room key");
  const key = hkdfSync(
    "sha256",
    Buffer.from(secret, "hex"),
    Buffer.alloc(0),
    domain,
    32,
  );
  function seal(path, data, iv) {
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(path));
    return Buffer.concat([
      iv,
      cipher.update(data),
      cipher.final(),
      cipher.getAuthTag(),
    ]).toString("base64url");
  }
  function open(path, token) {
    const bytes = Buffer.from(token, "base64url");
    const iv = bytes.subarray(0, 12);
    const cipher = createDecipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(path));
    cipher.setAuthTag(bytes.subarray(-16));
    return {
      iv,
      data: Buffer.concat([
        cipher.update(bytes.subarray(12, -16)),
        cipher.final(),
      ]),
    };
  }
  return { seal, open };
}
