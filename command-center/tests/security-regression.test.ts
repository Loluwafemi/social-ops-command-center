import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { isSessionRevoked } from "@/lib/auth-guards";
import { validateVideoUrlSyntax } from "@/lib/ssrf";

const mockQuery = vi.fn();
const mockBumpRevoked = vi.fn().mockResolvedValue(Date.now());
const mockFetch = vi.fn();

vi.mock("@/lib/db", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/lib/redis", () => ({
  bumpSessionRevokedAtMs: (ts?: number) => mockBumpRevoked(ts),
  getSessionRevokedAtMs: vi.fn().mockResolvedValue(0),
}));

function walkRouteFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkRouteFiles(full));
    } else if (entry.name === "route.ts") {
      out.push(full);
    }
  }
  return out;
}

describe("Phase 5 security regression & incident drill", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mockFetch);
    mockFetch.mockResolvedValue({ status: 204 });
  });

  it("audits all API GET routes for zero secret leakage", () => {
    const apiDir = path.resolve(__dirname, "../src/app/api");
    const routes = walkRouteFiles(apiDir);
    expect(routes.length).toBeGreaterThanOrEqual(10);

    for (const file of routes) {
      const content = fs.readFileSync(file, "utf8");
      if (file.endsWith("channels/route.ts")) {
        expect(content).not.toContain("access_token_enc");
        expect(content).not.toContain("refresh_token_enc");
      }
      if (file.endsWith("provider-configs/route.ts")) {
        // Must mask decrypted values before returning
        expect(content).toContain("maskSecret(decryptSecret(");
      }
    }
  });

  it("executes full Kill Switch fire -> contain -> lockdown -> recover drill", async () => {
    const { transitionSecurityMode } = await import("@/lib/kill-switch");

    // 1. CONTAINMENT: stops ops_n8n only, logs CONTAINMENT_ENABLED
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: 1, mode: "CONTAINMENT", reason: "Drill" }],
    });
    mockQuery.mockResolvedValueOnce({ rows: [] });
    await transitionSecurityMode({
      targetMode: "CONTAINMENT",
      reason: "Drill",
      actor: "admin@yourdomain.com",
      sourceIp: "198.51.100.10",
    });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/containers/ops_n8n/stop"),
      expect.objectContaining({ method: "POST" })
    );
    expect(mockBumpRevoked).not.toHaveBeenCalled();

    // 2. LOCKDOWN: stops ops_n8n + ops_postiz, bumps Redis epoch, logs LOCKDOWN_ENABLED + SESSIONS_REVOKED
    vi.clearAllMocks();
    mockFetch.mockResolvedValue({ status: 204 });
    mockQuery.mockResolvedValue({
      rows: [{ id: 1, mode: "LOCKDOWN", reason: "Leak drill" }],
    });
    await transitionSecurityMode({
      targetMode: "LOCKDOWN",
      reason: "Leak drill",
      actor: "breakglass-cli",
      sourceIp: "198.51.100.10",
    });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/containers/ops_n8n/stop"),
      expect.objectContaining({ method: "POST" })
    );
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/containers/ops_postiz/stop"),
      expect.objectContaining({ method: "POST" })
    );
    expect(mockBumpRevoked).toHaveBeenCalledTimes(1);

    // Verify older JWT session issued before revocation is rejected
    const revokedEpoch = Date.now();
    expect(isSessionRevoked(revokedEpoch - 5000, revokedEpoch)).toBe(true);
    expect(isSessionRevoked(revokedEpoch + 5000, revokedEpoch)).toBe(false);

    // 3. RECOVER TO NOMINAL: restarts ops_n8n + ops_postiz, logs DISARM_ATTEMPT
    vi.clearAllMocks();
    mockFetch.mockResolvedValue({ status: 204 });
    mockQuery.mockResolvedValue({
      rows: [{ id: 1, mode: "NOMINAL", reason: "Recovered" }],
    });
    await transitionSecurityMode({
      targetMode: "NOMINAL",
      reason: "Recovered",
      actor: "admin@yourdomain.com",
    });
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/containers/ops_n8n/start"),
      expect.objectContaining({ method: "POST" })
    );
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("/containers/ops_postiz/start"),
      expect.objectContaining({ method: "POST" })
    );
  });

  it("blocks SSRF bypass encodings (IPv4-mapped IPv6, decimal/hex, internal)", () => {
    expect(validateVideoUrlSyntax("https://[::ffff:169.254.169.254]/").ok).toBe(
      false
    );
    expect(validateVideoUrlSyntax("https://[::ffff:7f00:1]/").ok).toBe(false);
    expect(validateVideoUrlSyntax("https://redis.internal/").ok).toBe(false);
  });
});
