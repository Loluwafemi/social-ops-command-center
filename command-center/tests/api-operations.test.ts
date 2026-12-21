import { beforeEach, describe, expect, it, vi } from "vitest";

const mockQuery = vi.fn();
const mockAuth = vi.fn();
const mockGetSecurityState = vi.fn();
const mockLogSecurityAuditEvent = vi.fn().mockResolvedValue(undefined);
const mockConsumeOAuthState = vi.fn();
const mockValidateExternalVideoUrl = vi.fn();

vi.mock("@/lib/db", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("@/lib/redis", () => ({
  consumeOAuthState: (s: string) => mockConsumeOAuthState(s),
  setOAuthState: vi.fn(),
  getSessionRevokedAtMs: vi.fn().mockResolvedValue(0),
}));

vi.mock("@/lib/ssrf", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/ssrf")>("@/lib/ssrf");
  return {
    ...actual,
    validateExternalVideoUrl: (url: string) =>
      mockValidateExternalVideoUrl(url),
  };
});

vi.mock("@/lib/kill-switch", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/kill-switch")>(
      "@/lib/kill-switch"
    );
  return {
    ...actual,
    getSecurityState: () => mockGetSecurityState(),
    logSecurityAuditEvent: (...args: unknown[]) =>
      mockLogSecurityAuditEvent(...args),
  };
});

describe("API: queue, moderation, preferences, and OAuth callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it("rejects SSRF video_url and logs SSRF_BLOCKED to security_audit_log", async () => {
    const { POST } = await import("@/app/api/queue/route");
    mockValidateExternalVideoUrl.mockResolvedValue({
      ok: false,
      reason: "Target IP address is in a blocked range",
    });

    const res = await POST(
      new Request("https://ops.example.com/api/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "SSRF Probe",
          video_url: "https://169.254.169.254/latest/meta-data",
          platforms: ["youtube"],
        }),
      })
    );

    expect(res.status).toBe(400);
    expect(mockLogSecurityAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "SSRF_BLOCKED",
        actor: "admin@yourdomain.com",
      })
    );
  });

  it("creates queue item when video_url passes SSRF validation", async () => {
    const { POST } = await import("@/app/api/queue/route");
    mockValidateExternalVideoUrl.mockResolvedValue({
      ok: true,
      url: new URL("https://cdn.example.com/clip.mp4"),
      resolvedIps: ["93.184.216.34"],
    });
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: "q1", title: "Launch Clip", status: "SCHEDULED" }],
    });

    const res = await POST(
      new Request("https://ops.example.com/api/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Launch Clip",
          video_url: "https://cdn.example.com/clip.mp4",
          platforms: ["youtube", "tiktok"],
          status: "SCHEDULED",
        }),
      })
    );
    expect(res.status).toBe(201);
  });

  it("normalizes moderation keywords to lowercase and blocks in CONTAINMENT", async () => {
    const { POST } = await import("@/app/api/moderation/route");
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: "r1", keyword: "pricing", match_type: "WORD_BOUNDARY" }],
    });

    const res = await POST(
      new Request("https://ops.example.com/api/moderation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: "ALL",
          keyword: "  PrIcInG ",
          match_type: "WORD_BOUNDARY",
          reply_template: "See bio link!",
        }),
      })
    );
    expect(res.status).toBe(201);
    const params = mockQuery.mock.calls[0][1] as unknown[];
    expect(params[1]).toBe("pricing");

    mockGetSecurityState.mockResolvedValue({
      id: 1,
      mode: "CONTAINMENT",
      reason: "Paused",
      triggered_by: "admin@yourdomain.com",
      sessions_revoked_at: null,
      updated_at: new Date().toISOString(),
    });
    const blockedRes = await POST(
      new Request("https://ops.example.com/api/moderation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: "ALL",
          keyword: "help",
          reply_template: "Hi",
        }),
      })
    );
    expect(blockedRes.status).toBe(423);
  });

  it("persists guide dismissals in user_preferences", async () => {
    const { PUT } = await import("@/app/api/user-preferences/route");
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          user_email: "admin@yourdomain.com",
          dismissed_guides: ["tour_dashboard"],
          completed_guides: [],
        },
      ],
    });

    const res = await PUT(
      new Request("https://ops.example.com/api/user-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dismissGuide: "tour_dashboard" }),
      })
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as { dismissed_guides: string[] };
    expect(json.dismissed_guides).toContain("tour_dashboard");
  });

  it("rejects invalid or expired OAuth CSRF state on callback", async () => {
    const { GET } = await import("@/app/api/oauth/[platform]/callback/route");
    mockConsumeOAuthState.mockResolvedValue(null);

    const res = await GET(
      new Request(
        "https://ops.example.com/api/oauth/youtube/callback?code=abc&state=bad_state"
      ),
      { params: Promise.resolve({ platform: "youtube" }) }
    );
    expect(res.status).toBe(400);
  });
});
