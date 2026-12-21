import { describe, expect, it } from "vitest";
import {
  isAllowedAdminEmail,
  isSessionRevoked,
  verifyBreakglassToken,
} from "@/lib/auth-guards";

describe("auth guards", () => {
  it("enforces case-insensitive ALLOWED_ADMIN_EMAILS allowlist", () => {
    const allowlist = "Admin@YourDomain.com, operator@yourdomain.com ";
    expect(isAllowedAdminEmail("admin@yourdomain.com", allowlist)).toBe(true);
    expect(isAllowedAdminEmail(" OPERATOR@YOURDOMAIN.COM ", allowlist)).toBe(
      true
    );
    expect(isAllowedAdminEmail("intruder@evil.com", allowlist)).toBe(false);
    expect(isAllowedAdminEmail(null, allowlist)).toBe(false);
  });

  it("evaluates session revocation epoch accurately", () => {
    expect(isSessionRevoked(1000, 0)).toBe(false);
    expect(isSessionRevoked(2000, 1500)).toBe(false);
    expect(isSessionRevoked(1000, 1500)).toBe(true);
    expect(isSessionRevoked(undefined, 1500)).toBe(true);
  });

  it("verifies break-glass bearer token using timing-safe comparison", () => {
    const token = "b".repeat(48);
    expect(verifyBreakglassToken(`Bearer ${token}`, token)).toBe(true);
    expect(verifyBreakglassToken("Bearer wrong", token)).toBe(false);
    expect(verifyBreakglassToken(null, token)).toBe(false);
    expect(
      verifyBreakglassToken(
        "Bearer changeme_48_char_breakglass_token",
        "changeme_48_char_breakglass_token"
      )
    ).toBe(false);
  });
});
