import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { query } from "@/lib/db";
import { isSocialPlatform } from "@/lib/oauth-providers";

export async function GET(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;

  const [rulesRes, processedCountRes] = await Promise.all([
    query(
      `SELECT id, platform, keyword, match_type, reply_template,
              is_active, trigger_count, created_at
       FROM keyword_rules
       ORDER BY created_at DESC`
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM processed_comments`
    ),
  ]);

  return NextResponse.json({
    items: rulesRes.rows,
    processed_comments_count: Number(processedCountRes.rows[0]?.total ?? 0),
  });
}

export async function POST(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;

  let body: {
    platform?: string;
    keyword?: string;
    match_type?: string;
    reply_template?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const platform = (body.platform ?? "ALL").trim();
  if (platform !== "ALL" && !isSocialPlatform(platform)) {
    return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
  }

  const keyword = (body.keyword ?? "").trim().toLowerCase();
  if (!keyword || keyword.length > 120) {
    return NextResponse.json(
      { error: "keyword must be 1–120 characters" },
      { status: 400 }
    );
  }

  const matchType = body.match_type === "EXACT" ? "EXACT" : "WORD_BOUNDARY";
  const replyTemplate = (body.reply_template ?? "").trim();
  if (!replyTemplate) {
    return NextResponse.json(
      { error: "reply_template is required" },
      { status: 400 }
    );
  }

  const res = await query(
    `INSERT INTO keyword_rules (platform, keyword, match_type, reply_template)
     VALUES ($1, $2, $3, $4)
     RETURNING id, platform, keyword, match_type, reply_template, is_active, trigger_count, created_at`,
    [platform, keyword, matchType, replyTemplate]
  );

  return NextResponse.json(res.rows[0], { status: 201 });
}

export async function PATCH(req: Request) {
  const guard = await requireAdminApi(req);
  if (!guard.ok) return guard.response;

  let body: { id?: string; is_active?: boolean };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.id || typeof body.is_active !== "boolean") {
    return NextResponse.json(
      { error: "id and boolean is_active are required" },
      { status: 400 }
    );
  }

  const res = await query(
    `UPDATE keyword_rules
     SET is_active = $2
     WHERE id = $1
     RETURNING id, platform, keyword, match_type, reply_template, is_active, trigger_count, created_at`,
    [body.id, body.is_active]
  );

  if (res.rows.length === 0) {
    return NextResponse.json({ error: "Rule not found" }, { status: 404 });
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

  await query(`DELETE FROM keyword_rules WHERE id = $1`, [id]);
  return NextResponse.json({ deleted: id });
}
