import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptSecret } from "@/lib/crypto";

const TEST_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const BREAKGLASS = "x".repeat(48);

const mockQuery = vi.fn();
const mockAuth = vi.fn();
const mockGetSecurityState = vi.fn();
const mockTransitionSecurityMode = vi.fn();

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
    transitionSecurityMode: (...args: unknown[]) =>
      mockTransitionSecurityMode(...args),
  };
});

describe("API: security & masked provider secrets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CONFIG_ENCRYPTION_KEY = TEST_KEY;
    process.env.KILL_SWITCH_BREAKGLASS_TOKEN = BREAKGLASS;
    process.env.ALLOWED_ADMIN_EMAILS = "admin@yourdomain.com";
    mockGetSecurityState.mockResolvedValue({
      id: 1,
      mode: "NOMINAL",
      reason: "Initial",
      triggered_by: "system",
      sessions_revoked_at: null,
      updated_at: new Date().toISOString(),
    });
  });

  it("kill-switch rejects unauthenticated calls and accepts break-glass token", async () => {
    const { GET, POST } = await import(
      "@/app/api/security/kill-switch/route"
    );
    mockAuth.mockResolvedValue(null);

    const unauthRes = await GET(
      new Request("https://ops.example.com/api/security/kill-switch")
    );
    expect(unauthRes.status).toBe(401);

    const bgGetRes = await GET(
      new Request("https://ops.example.com/api/security/kill-switch", {
        headers: { Authorization: `Bearer ${BREAKGLASS}` },
      })
    );
    expect(bgGetRes.status).toBe(200);

    const badPhraseRes = await POST(
      new Request("https://ops.example.com/api/security/kill-switch", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${BREAKGLASS}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "LOCKDOWN",
          reason: "Incident",
          confirmPhrase: "WRONG",
        }),
      })
    );
    expect(badPhraseRes.status).toBe(400);

    mockTransitionSecurityMode.mockResolvedValue({
      id: 1,
      mode: "CONTAINMENT",
      reason: "Incident",
    });
    const okPostRes = await POST(
      new Request("https://ops.example.com/api/security/kill-switch", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${BREAKGLASS}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          mode: "CONTAINMENT",
          reason: "Incident",
          confirmPhrase: "CONTAINMENT",
        }),
      })
    );
    expect(okPostRes.status).toBe(200);
    expect(mockTransitionSecurityMode).toHaveBeenCalledWith(
      expect.objectContaining({
        targetMode: "CONTAINMENT",
        actor: "breakglass-cli",
      })
    );
  });

  it("provider-configs GET never leaks plaintext secrets and PUT encrypts secrets", async () => {
    const { GET, PUT } = await import("@/app/api/provider-configs/route");
    mockAuth.mockResolvedValue({ user: { email: "admin@yourdomain.com" } });

    const secretId = "client_id_super_secret_9876";
    const secretKey = "client_secret_value_4321";
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          provider: "youtube",
          client_id_enc: encryptSecret(secretId, TEST_KEY),
          client_secret_enc: encryptSecret(secretKey, TEST_KEY),
          extra_config_enc: null,
          redirect_uri: "https://ops.example.com/api/oauth/youtube/callback",
          is_configured: true,
          updated_by: "admin@yourdomain.com",
          updated_at: new Date().toISOString(),
        },
      ],
    });

    const getRes = await GET(
      new Request("https://ops.example.com/api/provider-configs")
    );
    expect(getRes.status).toBe(200);
    const bodyText = await getRes.text();
    expect(bodyText).not.toContain(secretId);
    expect(bodyText).not.toContain(secretKey);
    expect(bodyText).toContain('"last4":"9876"');
    expect(bodyText).toContain('"last4":"4321"');

    mockQuery.mockResolvedValueOnce({ rows: [] });
    const putRes = await PUT(
      new Request("https://ops.example.com/api/provider-configs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "youtube",
          clientId: "raw_id_1234",
          clientSecret: "raw_secret_5678",
        }),
      })
    );
    expect(putRes.status).toBe(200);
    const sqlParams = mockQuery.mock.calls[1][1] as unknown[];
    expect(String(sqlParams[1])).toMatch(/^v1:/);
    expect(String(sqlParams[2])).toMatch(/^v1:/);
  });

  it("blocks provider-configs PUT in CONTAINMENT while allowing audit-log GET", async () => {
    mockGetSecurityState.mockResolvedValue({
      id: 1,
      mode: "CONTAINMENT",
      reason: "Paused",
      triggered_by: "admin@yourdomain.com",
      sessions_revoked_at: null,
      updated_at: new Date().toISOString(),
    });
    mockAuth.mockResolvedValue({ user: { email: "admin@yourdomain.com" } });

    const { PUT } = await import("@/app/api/provider-configs/route");
    const putRes = await PUT(
      new Request("https://ops.example.com/api/provider-configs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "youtube", clientId: "abc" }),
      })
    );
    expect(putRes.status).toBe(423);

    const { GET: getAudit } = await import(
      "@/app/api/security/audit-log/route"
    );
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: 1, event_type: "CONTAINMENT_ENABLED" }] })
      .mockResolvedValueOnce({ rows: [{ total: "1" }] });
    const auditRes = await getAudit(
      new Request("https://ops.example.com/api/security/audit-log")
    );
    expect(auditRes.status).toBe(200);
  });
});
