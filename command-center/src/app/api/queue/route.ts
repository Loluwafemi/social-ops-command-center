import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { query } from "@/lib/db";
import { logSecurityAuditEvent } from "@/lib/kill-switch";
import { isSocialPlatform } from "@/lib/oauth-providers";
import { validateExternalVideoUrl } from "@/lib/ssrf";

const VALID_STATUSES = new Set([
  "DRAFT",
  "SCHEDULED",
  "PROCESSING",
  "PUBLISHED",
  "FAILED",
]);

export async function GET(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;

  const res = await query(
    `SELECT id, title, video_url, caption, platforms, scheduled_at,
            status, external_post_ids, error_log, created_at
     FROM content_queue
     ORDER BY created_at DESC
     LIMIT 100`
  );

  return NextResponse.json({ items: res.rows });
}

export async function POST(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;

  let body: {
    title?: string;
    video_url?: string;
    caption?: string;
    platforms?: string[];
    scheduled_at?: string | null;
    status?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const title = (body.title ?? "").trim();
  if (!title) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const ssrfCheck = await validateExternalVideoUrl(body.video_url ?? "");
  if (!ssrfCheck.ok) {
    await logSecurityAuditEvent({
      eventType: "SSRF_BLOCKED",
      actor: guard.email,
      sourceIp: guard.sourceIp,
      metadata: { video_url: body.video_url ?? "", reason: ssrfCheck.reason },
    }).catch(() => undefined);

    return NextResponse.json(
      { error: `SSRF_BLOCKED: ${ssrfCheck.reason}` },
      { status: 400 }
    );
  }

  const platforms = Array.isArray(body.platforms)
    ? body.platforms.filter((p) => isSocialPlatform(p))
    : [];
  const status =
    body.status && VALID_STATUSES.has(body.status) ? body.status : "DRAFT";

  const res = await query(
    `INSERT INTO content_queue (title, video_url, caption, platforms, scheduled_at, status)
     VALUES ($1, $2, $3, $4::text[], $5, $6)
     RETURNING id, title, video_url, caption, platforms, scheduled_at, status, external_post_ids, error_log, created_at`,
    [
      title,
      ssrfCheck.url.toString(),
      body.caption ?? "",
      platforms,
      body.scheduled_at || null,
      status,
    ]
  );

  return NextResponse.json(res.rows[0], { status: 201 });
}

export async function PATCH(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;

  let body: { id?: string; status?: string; scheduled_at?: string | null };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }
  if (body.status && !VALID_STATUSES.has(body.status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const res = await query(
    `UPDATE content_queue
     SET status = COALESCE($2, status),
         scheduled_at = COALESCE($3, scheduled_at)
     WHERE id = $1
     RETURNING id, title, video_url, caption, platforms, scheduled_at, status, external_post_ids, error_log, created_at`,
    [body.id, body.status ?? null, body.scheduled_at ?? null]
  );

  if (res.rows.length === 0) {
    return NextResponse.json({ error: "Queue item not found" }, { status: 404 });
  }
  return NextResponse.json(res.rows[0]);
}

export async function DELETE(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  await query(`DELETE FROM content_queue WHERE id = $1`, [id]);
  return NextResponse.json({ deleted: id });
}
