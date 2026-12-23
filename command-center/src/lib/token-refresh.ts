import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { query } from "@/lib/db";
import { OAUTH_PROVIDERS, type SocialPlatform } from "@/lib/oauth-providers";

export type TokenRefreshResult =
  | { ok: true; expiresAt: Date | null }
  | { ok: false; error: string };

export async function refreshChannelToken(
  channelId: string
): Promise<TokenRefreshResult> {
  const channelRes = await query<{
    platform: SocialPlatform;
    refresh_token_enc: string | null;
  }>(
    `SELECT platform, refresh_token_enc
     FROM social_channels
     WHERE id = $1`,
    [channelId]
  );

  const channel = channelRes.rows[0];
  if (!channel) {
    return { ok: false, error: "Channel not found" };
  }
  if (!channel.refresh_token_enc) {
    await query(
      `UPDATE social_channels SET status = 'EXPIRED', updated_at = NOW()
       WHERE id = $1`,
      [channelId]
    );
    return { ok: false, error: "No refresh token exists" };
  }

  try {
    const refreshToken = decryptSecret(channel.refresh_token_enc);
    const spec = OAUTH_PROVIDERS[channel.platform];
    const params = new URLSearchParams();
    params.set("grant_type", "refresh_token");
    params.set("refresh_token", refreshToken);

    const providerConfigRes = await query<{
      client_id_enc: string | null;
      client_secret_enc: string | null;
    }>(
      `SELECT client_id_enc, client_secret_enc
       FROM provider_configs
       WHERE provider = $1`,
      [channel.platform]
    );
    const providerConfig = providerConfigRes.rows[0];
    if (providerConfig?.client_id_enc) {
      const clientId = decryptSecret(providerConfig.client_id_enc);
      if (channel.platform === "tiktok") {
        params.set("client_key", clientId);
      } else {
        params.set("client_id", clientId);
      }
    }
    if (providerConfig?.client_secret_enc) {
      params.set(
        "client_secret",
        decryptSecret(providerConfig.client_secret_enc)
      );
    }

    const response = await fetch(spec.refreshUrl || spec.tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new Error(`Refresh failed with HTTP ${response.status}`);
    }

    const json = (await response.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!json.access_token) {
      throw new Error("Refresh response did not contain an access_token");
    }

    const expiresAt = json.expires_in
      ? new Date(Date.now() + json.expires_in * 1000)
      : null;
    await query(
      `UPDATE social_channels
       SET access_token_enc = $2,
           refresh_token_enc = COALESCE($3, refresh_token_enc),
           expires_at = $4,
           status = 'CONNECTED',
           updated_at = NOW()
       WHERE id = $1`,
      [
        channelId,
        encryptSecret(json.access_token),
        json.refresh_token ? encryptSecret(json.refresh_token) : null,
        expiresAt,
      ]
    );
    return { ok: true, expiresAt };
  } catch (error) {
    await query(
      `UPDATE social_channels SET status = 'EXPIRED', updated_at = NOW()
       WHERE id = $1`,
      [channelId]
    );
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Token refresh failed",
    };
  }
}
