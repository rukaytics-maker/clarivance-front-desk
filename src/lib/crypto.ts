import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM for stored third-party tokens (e.g. a Facebook Page token).
// CHANNEL_ENCRYPTION_KEY is 32 random bytes, base64 encoded
// (generate one with: openssl rand -base64 32).

function key() {
  const raw = process.env.CHANNEL_ENCRYPTION_KEY;
  if (!raw) return null;
  const buf = Buffer.from(raw, "base64");
  return buf.length === 32 ? buf : null;
}

export const encryptionConfigured = () => key() !== null;

export function encryptSecret(plain: string) {
  const k = key();
  if (!k) throw new Error("CHANNEL_ENCRYPTION_KEY is missing or not 32 bytes");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}

export function decryptSecret(token: string) {
  const k = key();
  if (!k) throw new Error("CHANNEL_ENCRYPTION_KEY is missing or not 32 bytes");
  const [v, iv, tag, data] = token.split(".");
  if (v !== "v1") throw new Error("unknown secret format");
  const decipher = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}
