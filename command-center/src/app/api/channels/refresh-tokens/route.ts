import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { query } from "@/lib/db";
import { refreshChannelToken } from "@/lib/token-refresh";

export async function POST(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;
  if (guard.securityState.mode !== "NOMINAL") {
    return NextResponse.json(
      { error: "Token refresh requires NOMINAL mode" },
      { status: 403 }
    );
  }

  const channels = await query<{ id: string }>(
    `SELECT id
     FROM social_channels
     WHERE status = 'CONNECTED'
       AND expires_at IS NOT NULL
       AND expires_at <= NOW() + INTERVAL '15 minutes'
     ORDER BY expires_at ASC`
  );

  const results = [];
  for (const channel of channels.rows) {
    results.push({
      id: channel.id,
      ...(await refreshChannelToken(channel.id)),
    });
  }

  return NextResponse.json({
    refreshed: results.filter((result) => result.ok).length,
    expired: results.filter((result) => !result.ok).length,
    results,
  });
}
