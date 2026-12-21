import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION_PREFIX = "v1";

function parseEncryptionKey(hexKey?: string): Buffer {
  const key = (hexKey ?? process.env.CONFIG_ENCRYPTION_KEY ?? "").trim();
  if (!/^[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error(
      "CONFIG_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)"
    );
  }
  return Buffer.from(key, "hex");
}

export function encryptSecret(plaintext: string, hexKey?: string): string {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new Error("Cannot encrypt empty secret");
  }
  const key = parseEncryptionKey(hexKey);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${VERSION_PREFIX}:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecret(payload: string, hexKey?: string): string {
  if (typeof payload !== "string") {
    throw new Error("Encrypted payload must be a string");
  }
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error("Unsupported encrypted payload format");
  }
  const [, ivHex, tagHex, cipherHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const ciphertext = Buffer.from(cipherHex, "hex");

  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES || ciphertext.length === 0) {
    throw new Error("Malformed encrypted payload");
  }

  const key = parseEncryptionKey(hexKey);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export interface MaskedSecretHint {
  is_configured: boolean;
  last4: string | null;
}

export function maskSecret(value: string | null | undefined): MaskedSecretHint {
  if (!value || value.length === 0) {
    return { is_configured: false, last4: null };
  }
  const last4 = value.length >= 4 ? value.slice(-4) : "****";
  return { is_configured: true, last4 };
}
