import crypto from "node:crypto";

export function parseAllowedAdminEmails(raw?: string): Set<string> {
  const value = raw ?? process.env.ALLOWED_ADMIN_EMAILS ?? "";
  return new Set(
    value
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.length > 0)
  );
}

export function isAllowedAdminEmail(
  email: string | null | undefined,
  allowlistRaw?: string
): boolean {
  if (!email || typeof email !== "string") return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const allowed = parseAllowedAdminEmails(allowlistRaw);
  return allowed.has(normalized);
}

export function isSessionRevoked(
  tokenIssuedAtMs: number | undefined,
  revokedAtMs: number
): boolean {
  if (!revokedAtMs || revokedAtMs <= 0) return false;
  if (!tokenIssuedAtMs || !Number.isFinite(tokenIssuedAtMs)) return true;
  return tokenIssuedAtMs < revokedAtMs;
}

export function verifyBreakglassToken(
  authHeader: string | null | undefined,
  expectedToken?: string
): boolean {
  const expected = (
    expectedToken ??
    process.env.KILL_SWITCH_BREAKGLASS_TOKEN ??
    ""
  ).trim();
  if (!expected || expected.startsWith("changeme_")) return false;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const provided = authHeader.slice("Bearer ".length).trim();
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(provided, "utf8"),
    Buffer.from(expected, "utf8")
  );
}
