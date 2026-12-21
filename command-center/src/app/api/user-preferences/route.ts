import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { query } from "@/lib/db";

export async function GET(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;

  const res = await query<{
    user_email: string;
    dismissed_guides: string[];
    completed_guides: string[];
    updated_at: string;
  }>(
    `SELECT user_email, dismissed_guides, completed_guides, updated_at
     FROM user_preferences
     WHERE user_email = $1`,
    [guard.email]
  );

  if (res.rows.length === 0) {
    return NextResponse.json({
      user_email: guard.email,
      dismissed_guides: [],
      completed_guides: [],
    });
  }
  return NextResponse.json(res.rows[0]);
}

export async function PUT(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;

  let body: {
    dismissGuide?: string;
    completeGuide?: string;
    resetGuides?: boolean;
  };
  try {
    body = (await req.json()) as {
      dismissGuide?: string;
      completeGuide?: string;
      resetGuides?: boolean;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.resetGuides) {
    const res = await query(
      `INSERT INTO user_preferences (user_email, dismissed_guides, completed_guides, updated_at)
       VALUES ($1, '{}', '{}', NOW())
       ON CONFLICT (user_email) DO UPDATE
         SET dismissed_guides = '{}',
             completed_guides = '{}',
             updated_at = NOW()
       RETURNING user_email, dismissed_guides, completed_guides, updated_at`,
      [guard.email]
    );
    return NextResponse.json(res.rows[0]);
  }

  const dismissArr = body.dismissGuide ? [body.dismissGuide] : [];
  const completeArr = body.completeGuide ? [body.completeGuide] : [];

  const res = await query(
    `INSERT INTO user_preferences (user_email, dismissed_guides, completed_guides, updated_at)
     VALUES ($1, $2::text[], $3::text[], NOW())
     ON CONFLICT (user_email) DO UPDATE
       SET dismissed_guides = ARRAY(
             SELECT DISTINCT unnest(user_preferences.dismissed_guides || $2::text[])
           ),
           completed_guides = ARRAY(
             SELECT DISTINCT unnest(user_preferences.completed_guides || $3::text[])
           ),
           updated_at = NOW()
     RETURNING user_email, dismissed_guides, completed_guides, updated_at`,
    [guard.email, dismissArr, completeArr]
  );

  return NextResponse.json(res.rows[0]);
}
