import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { query } from "@/lib/db";

export async function GET(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;

  const res = await query(
    `SELECT id, platform, account_name, account_handle, avatar_url,
            postiz_integration_id, scopes, status, expires_at, updated_at
     FROM social_channels
     ORDER BY updated_at DESC`
  );

  return NextResponse.json({ items: res.rows });
}

export async function DELETE(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Channel id is required" }, { status: 400 });
  }

  await query(`DELETE FROM social_channels WHERE id = $1`, [id]);
  return NextResponse.json({ deleted: id });
}
