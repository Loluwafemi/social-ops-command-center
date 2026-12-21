import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { query } from "@/lib/db";

export async function GET(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;

  const [metricsRes, summaryRes, queueRes, channelsRes] = await Promise.all([
    query(
      `SELECT id, post_id, platform, views, likes, comments_count,
              replies_sent, monetization_status, recorded_at
       FROM post_metrics
       ORDER BY recorded_at DESC
       LIMIT 30`
    ),
    query<{
      total_views: string;
      total_likes: string;
      total_replies: string;
    }>(
      `SELECT COALESCE(SUM(views), 0)::text AS total_views,
              COALESCE(SUM(likes), 0)::text AS total_likes,
              COALESCE(SUM(replies_sent), 0)::text AS total_replies
       FROM post_metrics`
    ),
    query<{ scheduled_count: string }>(
      `SELECT COUNT(*)::text AS scheduled_count
       FROM content_queue
       WHERE status = 'SCHEDULED'`
    ),
    query<{ connected_count: string }>(
      `SELECT COUNT(*)::text AS connected_count
       FROM social_channels
       WHERE status = 'CONNECTED'`
    ),
  ]);

  return NextResponse.json({
    snapshots: metricsRes.rows,
    totals: {
      views: Number(summaryRes.rows[0]?.total_views ?? 0),
      likes: Number(summaryRes.rows[0]?.total_likes ?? 0),
      replies_sent: Number(summaryRes.rows[0]?.total_replies ?? 0),
      scheduled_videos: Number(queueRes.rows[0]?.scheduled_count ?? 0),
      connected_channels: Number(channelsRes.rows[0]?.connected_count ?? 0),
    },
  });
}
