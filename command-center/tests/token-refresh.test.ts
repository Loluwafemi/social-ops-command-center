import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptSecret } from "@/lib/crypto";

const TEST_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const mockQuery = vi.fn();
const mockAuth = vi.fn();
const mockGetSecurityState = vi.fn();

vi.mock("@/lib/db", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("@/lib/kill-switch", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/kill-switch")>(
      "@/lib/kill-switch"
    );
  return {
    ...actual,
    getSecurityState: () => mockGetSecurityState(),
  };
});

describe("token refresh", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CONFIG_ENCRYPTION_KEY = TEST_KEY;
    process.env.ALLOWED_ADMIN_EMAILS = "admin@yourdomain.com";
    mockAuth.mockResolvedValue({ user: { email: "admin@yourdomain.com" } });
    mockGetSecurityState.mockResolvedValue({
      id: 1,
      mode: "NOMINAL",
      reason: "Nominal",
      triggered_by: "system",
      sessions_revoked_at: null,
      updated_at: new Date().toISOString(),
    });
  });

  it("successfully refreshes and updates encrypted token columns", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            platform: "youtube",
            refresh_token_enc: encryptSecret("refresh-1", TEST_KEY),
          },
        ],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            client_id_enc: encryptSecret("client-id", TEST_KEY),
            client_secret_enc: encryptSecret("client-secret", TEST_KEY),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          access_token: "access-new",
          refresh_token: "refresh-new",
          expires_in: 3600,
        }),
      })
    );

    const { refreshChannelToken } = await import("@/lib/token-refresh");
    const result = await refreshChannelToken("channel-1");

    expect(result.ok).toBe(true);
    const updateParams = mockQuery.mock.calls[2][1] as unknown[];
    expect(String(updateParams[1])).toMatch(/^v1:/);
    expect(String(updateParams[2])).toMatch(/^v1:/);
    expect(updateParams[3]).toBeInstanceOf(Date);
  });

  it("marks the channel EXPIRED when refresh fails", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            platform: "x",
            refresh_token_enc: encryptSecret("refresh-x", TEST_KEY),
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
      })
    );

    const { refreshChannelToken } = await import("@/lib/token-refresh");
    const result = await refreshChannelToken("channel-x");

    expect(result.ok).toBe(false);
    expect(String(mockQuery.mock.calls[2][0])).toContain("status = 'EXPIRED'");
  });

  it("returns 403 outside NOMINAL mode and 401 for unauthenticated callers", async () => {
    mockGetSecurityState.mockResolvedValue({
      id: 1,
      mode: "CONTAINMENT",
      reason: "Paused",
      triggered_by: "admin@yourdomain.com",
      sessions_revoked_at: null,
      updated_at: new Date().toISOString(),
    });

    const { POST } = await import("@/app/api/channels/refresh-tokens/route");
    const contained = await POST(
      new Request("https://ops.example.com/api/channels/refresh-tokens", {
        method: "POST",
      })
    );
    expect(contained.status).toBe(403);

    mockGetSecurityState.mockResolvedValue({
      id: 1,
      mode: "NOMINAL",
      reason: "Nominal",
      triggered_by: "system",
      sessions_revoked_at: null,
      updated_at: new Date().toISOString(),
    });
    mockAuth.mockResolvedValue(null);
    const unauthorized = await POST(
      new Request("https://ops.example.com/api/channels/refresh-tokens", {
        method: "POST",
      })
    );
    expect(unauthorized.status).toBe(401);
  });
});
