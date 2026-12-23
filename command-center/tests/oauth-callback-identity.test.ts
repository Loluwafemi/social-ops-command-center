import { beforeEach, describe, expect, it, vi } from "vitest";
import { encryptSecret } from "@/lib/crypto";

const TEST_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const mockQuery = vi.fn();
const mockAuth = vi.fn();
const mockGetSecurityState = vi.fn();
const mockConsumeOAuthState = vi.fn();

vi.mock("@/lib/db", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/auth", () => ({
  auth: () => mockAuth(),
}));

vi.mock("@/lib/redis", () => ({
  consumeOAuthState: (state: string) => mockConsumeOAuthState(state),
  setOAuthState: vi.fn(),
  getSessionRevokedAtMs: vi.fn().mockResolvedValue(0),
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

describe("OAuth callback identity enrichment", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CONFIG_ENCRYPTION_KEY = TEST_KEY;
    process.env.ALLOWED_ADMIN_EMAILS = "admin@yourdomain.com";
    process.env.POSTIZ_API_URL = "http://postiz:4200/api/public/v1";
    process.env.POSTIZ_API_KEY = "postiz-key";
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

  it.each(["youtube", "instagram", "facebook", "tiktok", "x"] as const)(
    "persists real %s identity and Postiz integration id",
    async (platform) => {
      mockConsumeOAuthState.mockResolvedValue({
        provider: platform,
        userEmail: "admin@yourdomain.com",
        createdAt: Date.now(),
      });
      mockQuery
        .mockResolvedValueOnce({
          rows: [
            {
              client_id_enc: encryptSecret("client-id", TEST_KEY),
              client_secret_enc: encryptSecret("client-secret", TEST_KEY),
              redirect_uri: `https://ops.example.com/api/oauth/${platform}/callback`,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ id: `channel-${platform}` }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation(async (url: string) => {
          if (
            String(url).includes("oauth2.googleapis.com/token") ||
            String(url).includes("graph.facebook.com/v21.0/oauth/access_token") ||
            String(url).includes("open.tiktokapis.com/v2/oauth/token") ||
            String(url).includes("api.twitter.com/2/oauth2/token")
          ) {
            return {
              ok: true,
              json: async () => ({
                access_token: "access-real",
                refresh_token: "refresh-real",
                expires_in: 3600,
                scope: "read write",
              }),
            };
          }
          if (String(url).includes("youtube")) {
            return {
              ok: true,
              json: async () => ({
                items: [
                  {
                    snippet: {
                      title: "Real YouTube",
                      customUrl: "@real-youtube",
                      thumbnails: { default: { url: "https://img/youtube.png" } },
                    },
                  },
                ],
              }),
            };
          }
          if (
            String(url).includes("profile_picture_url") ||
            String(url).includes("instagram")
          ) {
            return {
              ok: true,
              json: async () => ({
                name: "Real Instagram",
                username: "real_insta",
                profile_picture_url: "https://img/instagram.png",
              }),
            };
          }
          if (String(url).includes("facebook")) {
            return {
              ok: true,
              json: async () => ({
                id: "fb-page",
                name: "Real Facebook",
                picture: { data: { url: "https://img/facebook.png" } },
              }),
            };
          }
          if (String(url).includes("tiktok")) {
            return {
              ok: true,
              json: async () => ({
                data: {
                  display_name: "Real TikTok",
                  open_id: "tiktok-open",
                  avatar_url: "https://img/tiktok.png",
                },
              }),
            };
          }
          if (String(url).includes("api.twitter.com/2/users/me")) {
            return {
              ok: true,
              json: async () => ({
                data: {
                  id: "x-id",
                  name: "Real X",
                  username: "real_x",
                  profile_image_url: "https://img/x.png",
                },
              }),
            };
          }
          if (String(url).includes("/integrations")) {
            return {
              ok: true,
              json: async () => ({ id: `postiz-${platform}` }),
            };
          }
          return { ok: false, status: 404 };
        })
      );

      const { GET } = await import(
        "@/app/api/oauth/[platform]/callback/route"
      );
      const response = await GET(
        new Request(
          `https://ops.example.com/api/oauth/${platform}/callback?code=abc&state=state`
        ),
        { params: Promise.resolve({ platform }) }
      );

      expect(response.status).toBe(307);
      const insertParams = mockQuery.mock.calls[1][1] as unknown[];
      expect(insertParams[1]).not.toBe(`${platform} Account`);
      expect(insertParams[3]).toBeTruthy();
      expect(String(insertParams[4])).toMatch(/^v1:/);
      expect(String(mockQuery.mock.calls[3][0])).toContain(
        "postiz_integration_id"
      );
    }
  );

  it("uses fallback values and completes when profile fetch fails", async () => {
    mockConsumeOAuthState.mockResolvedValue({
      provider: "youtube",
      userEmail: "admin@yourdomain.com",
      createdAt: Date.now(),
    });
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            client_id_enc: encryptSecret("client-id", TEST_KEY),
            client_secret_enc: encryptSecret("client-secret", TEST_KEY),
            redirect_uri: "https://ops.example.com/api/oauth/youtube/callback",
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [{ id: "channel-youtube" }] })
      .mockResolvedValueOnce({ rows: [] });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes("googleapis.com/token")) {
          return {
            ok: true,
            json: async () => ({
              access_token: "access-fallback",
              expires_in: 3600,
            }),
          };
        }
        if (String(url).includes("youtube/v3")) {
          return { ok: false, status: 500 };
        }
        return { ok: false, status: 404 };
      })
    );

    const { GET } = await import(
      "@/app/api/oauth/[platform]/callback/route"
    );
    const response = await GET(
      new Request(
        "https://ops.example.com/api/oauth/youtube/callback?code=abc&state=state"
      ),
      { params: Promise.resolve({ platform: "youtube" }) }
    );

    expect(response.status).toBe(307);
    const insertParams = mockQuery.mock.calls[1][1] as unknown[];
    expect(insertParams[1]).toBe("YouTube Account");
    expect(insertParams[2]).toBe("admin@yourdomain.com");
  });
});
