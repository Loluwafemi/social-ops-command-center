import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";

const TEST_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("crypto (AES-256-GCM)", () => {
  it("encrypts and decrypts secrets round-trip", () => {
    const plaintext = "super_secret_oauth_token_987654";
    const encrypted = encryptSecret(plaintext, TEST_KEY);
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(encrypted).not.toContain(plaintext);
    expect(decryptSecret(encrypted, TEST_KEY)).toBe(plaintext);
  });

  it("produces unique ciphertexts for identical plaintexts (random IV)", () => {
    const a = encryptSecret("same-secret", TEST_KEY);
    const b = encryptSecret("same-secret", TEST_KEY);
    expect(a).not.toBe(b);
  });

  it("rejects tampered ciphertext or auth tag", () => {
    const encrypted = encryptSecret("sensitive-key", TEST_KEY);
    const parts = encrypted.split(":");
    const tamperedTag = `${parts[0]}:${parts[1]}:${"00".repeat(16)}:${parts[3]}`;
    expect(() => decryptSecret(tamperedTag, TEST_KEY)).toThrow();

    const flippedCipher =
      parts[3].slice(0, -2) + (parts[3].endsWith("00") ? "ff" : "00");
    const tamperedCipher = `${parts[0]}:${parts[1]}:${parts[2]}:${flippedCipher}`;
    expect(() => decryptSecret(tamperedCipher, TEST_KEY)).toThrow();
  });

  it("rejects invalid encryption key length", () => {
    expect(() => encryptSecret("abc", "short_key")).toThrow();
  });

  it("masks secrets without leaking plaintext", () => {
    expect(maskSecret(null)).toEqual({ is_configured: false, last4: null });
    expect(maskSecret("")).toEqual({ is_configured: false, last4: null });
    expect(maskSecret("ghp_1234567890abcd")).toEqual({
      is_configured: true,
      last4: "abcd",
    });
    expect(maskSecret("ab")).toEqual({ is_configured: true, last4: "****" });
  });
});
