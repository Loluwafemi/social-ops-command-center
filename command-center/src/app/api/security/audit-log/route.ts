import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { query } from "@/lib/db";

export async function GET(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page") || "1"));
  const limit = Math.min(
    100,
    Math.max(1, Number(url.searchParams.get("limit") || "25"))
  );
  const offset = (page - 1) * limit;

  const [rowsRes, countRes] = await Promise.all([
    query(
      `SELECT id, event_type, actor, source_ip, metadata, created_at
       FROM security_audit_log
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM security_audit_log`
    ),
  ]);

  return NextResponse.json({
    items: rowsRes.rows,
    page,
    limit,
    total: Number(countRes.rows[0]?.total ?? 0),
  });
}
