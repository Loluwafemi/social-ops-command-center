import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { decryptSecret } from "@/lib/crypto";
import { query } from "@/lib/db";
import { getOAuthCallbackUrl } from "@/lib/help-content";
import { isSocialPlatform, OAUTH_PROVIDERS } from "@/lib/oauth-providers";
import { setOAuthState } from "@/lib/redis";

function base64Url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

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

  const cfgRes = await query<{
    client_id_enc: string | null;
    redirect_uri: string | null;
  }>(
    `SELECT client_id_enc, redirect_uri FROM provider_configs WHERE provider = $1`,
    [platform]
  );

  const row = cfgRes.rows[0];
  if (!row?.client_id_enc) {
    return NextResponse.json(
      { error: `Configure ${platform} Client ID & Secret first` },
      { status: 400 }
    );
  }

  const clientId = decryptSecret(row.client_id_enc);
  const spec = OAUTH_PROVIDERS[platform];
  const origin = new URL(req.url).origin;
  const redirectUri = row.redirect_uri || getOAuthCallbackUrl(platform, origin);

  const state = base64Url(crypto.randomBytes(24));
  let codeVerifier: string | undefined;
  let codeChallenge: string | undefined;

  if (spec.usesPkce) {
    codeVerifier = base64Url(crypto.randomBytes(32));
    codeChallenge = base64Url(
      crypto.createHash("sha256").update(codeVerifier).digest()
    );
  }

  await setOAuthState(state, {
    provider: platform,
    codeVerifier,
    userEmail: guard.email,
    createdAt: Date.now(),
  });

  const authUrl = new URL(spec.authUrl);
  if (platform === "tiktok") {
    authUrl.searchParams.set("client_key", clientId);
    authUrl.searchParams.set("scope", spec.scopes.join(","));
  } else {
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("scope", spec.scopes.join(" "));
  }
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("state", state);

  if (platform === "youtube") {
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
  }
  if (codeChallenge) {
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
  }

  return NextResponse.redirect(authUrl.toString());
}
