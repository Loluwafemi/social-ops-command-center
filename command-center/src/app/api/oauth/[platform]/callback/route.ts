import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { query } from "@/lib/db";
import { getOAuthCallbackUrl } from "@/lib/help-content";
import { isSocialPlatform, OAUTH_PROVIDERS } from "@/lib/oauth-providers";
import { consumeOAuthState } from "@/lib/redis";

export async function GET(
  req: Request,
  context: { params: Promise<{ platform: string }> }
) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;

  const { platform } = await context.params;
  if (!isSocialPlatform(platform)) {
    return NextResponse.json({ error: "Unsupported platform" }, { status: 400 });
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      new URL(`/channels?oauth_error=${encodeURIComponent(oauthError)}`, url.origin)
    );
  }

  if (!code || !state) {
    return NextResponse.json(
      { error: "Missing OAuth code or state" },
      { status: 400 }
    );
  }

  const statePayload = await consumeOAuthState(state);
  if (!statePayload || statePayload.provider !== platform) {
    return NextResponse.json(
      { error: "Invalid or expired OAuth CSRF state" },
      { status: 400 }
    );
  }

  const cfgRes = await query<{
    client_id_enc: string | null;
    client_secret_enc: string | null;
    redirect_uri: string | null;
  }>(
    `SELECT client_id_enc, client_secret_enc, redirect_uri
     FROM provider_configs WHERE provider = $1`,
    [platform]
  );

  const row = cfgRes.rows[0];
  if (!row?.client_id_enc || !row?.client_secret_enc) {
    return NextResponse.json(
      { error: "Provider credentials are not configured" },
      { status: 400 }
    );
  }

  const clientId = decryptSecret(row.client_id_enc);
  const clientSecret = decryptSecret(row.client_secret_enc);
  const redirectUri = row.redirect_uri || getOAuthCallbackUrl(platform, url.origin);
  const spec = OAUTH_PROVIDERS[platform];

  const params = new URLSearchParams();
  params.set("grant_type", "authorization_code");
  params.set("code", code);
  params.set("redirect_uri", redirectUri);

  if (platform === "tiktok") {
    params.set("client_key", clientId);
    params.set("client_secret", clientSecret);
  } else {
    params.set("client_id", clientId);
    params.set("client_secret", clientSecret);
  }
  if (statePayload.codeVerifier) {
    params.set("code_verifier", statePayload.codeVerifier);
  }

  const tokenRes = await fetch(spec.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
    signal: AbortSignal.timeout(10_000),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => "Token exchange failed");
    return NextResponse.redirect(
      new URL(
        `/channels?oauth_error=${encodeURIComponent(errText.slice(0, 120))}`,
        url.origin
      )
    );
  }

  const tokenJson = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };

  if (!tokenJson.access_token) {
    return NextResponse.json(
      { error: "Provider did not return an access_token" },
      { status: 502 }
    );
  }

  const accessTokenEnc = encryptSecret(tokenJson.access_token);
  const refreshTokenEnc = tokenJson.refresh_token
    ? encryptSecret(tokenJson.refresh_token)
    : null;
  const expiresAt = tokenJson.expires_in
    ? new Date(Date.now() + tokenJson.expires_in * 1000)
    : null;
  const scopes = tokenJson.scope
    ? tokenJson.scope.split(/[\s,]+/).filter(Boolean)
    : spec.scopes;

  await query(
    `INSERT INTO social_channels (
       platform, account_name, account_handle, access_token_enc,
       refresh_token_enc, scopes, status, expires_at, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, 'CONNECTED', $7, NOW())`,
    [
      platform,
      `${spec.label} Account`,
      statePayload.userEmail,
      accessTokenEnc,
      refreshTokenEnc,
      scopes,
      expiresAt,
    ]
  );

  return NextResponse.redirect(
    new URL(`/channels?connected=${platform}`, url.origin)
  );
}
