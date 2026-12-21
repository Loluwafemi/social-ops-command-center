import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";
import { query } from "@/lib/db";
import { getOAuthCallbackUrl } from "@/lib/help-content";
import { isProviderName, isSocialPlatform } from "@/lib/oauth-providers";

interface ProviderConfigRow {
  provider: string;
  client_id_enc: string | null;
  client_secret_enc: string | null;
  extra_config_enc: string | null;
  redirect_uri: string | null;
  is_configured: boolean;
  updated_by: string | null;
  updated_at: string;
}

function safeDecryptHint(enc: string | null) {
  if (!enc) return { is_configured: false, last4: null };
  try {
    return maskSecret(decryptSecret(enc));
  } catch {
    return { is_configured: true, last4: "****" };
  }
}

export async function GET(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;

  const res = await query<ProviderConfigRow>(
    `SELECT provider, client_id_enc, client_secret_enc, extra_config_enc,
            redirect_uri, is_configured, updated_by, updated_at
     FROM provider_configs
     ORDER BY provider ASC`
  );

  const origin = new URL(req.url).origin;
  const items = res.rows.map((row) => ({
    provider: row.provider,
    is_configured: row.is_configured,
    client_id_hint: safeDecryptHint(row.client_id_enc),
    client_secret_hint: safeDecryptHint(row.client_secret_enc),
    extra_config_hint: safeDecryptHint(row.extra_config_enc),
    redirect_uri:
      row.redirect_uri ??
      (isSocialPlatform(row.provider)
        ? getOAuthCallbackUrl(row.provider, origin)
        : null),
    updated_by: row.updated_by,
    updated_at: row.updated_at,
  }));

  return NextResponse.json({ items });
}

export async function PUT(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;

  let body: {
    provider?: string;
    clientId?: string;
    clientSecret?: string;
    extraConfig?: string;
    redirectUri?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const provider = (body.provider ?? "").trim().toLowerCase();
  if (!isProviderName(provider)) {
    return NextResponse.json({ error: "Invalid provider" }, { status: 400 });
  }

  const clientIdEnc = body.clientId?.trim()
    ? encryptSecret(body.clientId.trim())
    : null;
  const clientSecretEnc = body.clientSecret?.trim()
    ? encryptSecret(body.clientSecret.trim())
    : null;
  const extraConfigEnc = body.extraConfig?.trim()
    ? encryptSecret(body.extraConfig.trim())
    : null;

  const isConfigured = Boolean(clientIdEnc || clientSecretEnc || extraConfigEnc);
  const origin = new URL(req.url).origin;
  const redirectUri =
    body.redirectUri?.trim() ||
    (isSocialPlatform(provider) ? getOAuthCallbackUrl(provider, origin) : null);

  await query(
    `INSERT INTO provider_configs (
       provider, client_id_enc, client_secret_enc, extra_config_enc,
       redirect_uri, is_configured, updated_by, updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (provider) DO UPDATE
       SET client_id_enc = COALESCE($2, provider_configs.client_id_enc),
           client_secret_enc = COALESCE($3, provider_configs.client_secret_enc),
           extra_config_enc = COALESCE($4, provider_configs.extra_config_enc),
           redirect_uri = COALESCE($5, provider_configs.redirect_uri),
           is_configured = ($6 OR provider_configs.is_configured),
           updated_by = $7,
           updated_at = NOW()`,
    [
      provider,
      clientIdEnc,
      clientSecretEnc,
      extraConfigEnc,
      redirectUri,
      isConfigured,
      guard.email,
    ]
  );

  return NextResponse.json({
    provider,
    is_configured: true,
    redirect_uri: redirectUri,
  });
}

export async function DELETE(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const provider = (url.searchParams.get("provider") ?? "").trim().toLowerCase();
  if (!isProviderName(provider)) {
    return NextResponse.json({ error: "Invalid provider" }, { status: 400 });
  }

  await query(`DELETE FROM provider_configs WHERE provider = $1`, [provider]);
  return NextResponse.json({ deleted: provider });
}
