import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/api-guards";
import { query } from "@/lib/db";
import { getRedisClient } from "@/lib/redis";

async function checkHttp(url: string): Promise<"ONLINE" | "OFFLINE"> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    return res.status < 500 ? "ONLINE" : "OFFLINE";
  } catch {
    return "OFFLINE";
  }
}

export async function GET(req: Request) {
  const guard = await requireAdminApi(req, { allowContainment: true });
  if (!guard.ok) return guard.response;

  let postgres: "ONLINE" | "OFFLINE" = "OFFLINE";
  try {
    await query("SELECT 1");
    postgres = "ONLINE";
  } catch {
    postgres = "OFFLINE";
  }

  let redis: "ONLINE" | "OFFLINE" = "OFFLINE";
  try {
    const pong = await getRedisClient().ping();
    if (pong === "PONG") redis = "ONLINE";
  } catch {
    redis = "OFFLINE";
  }

  const postizBase = (
    process.env.POSTIZ_API_URL || "http://postiz:4200/api/public/v1"
  ).replace(/\/api\/public\/v1\/?$/, "");
  const [n8n, postiz] = await Promise.all([
    checkHttp("http://n8n:5678/healthz"),
    checkHttp(postizBase),
  ]);

  return NextResponse.json({
    services: { postgres, redis, n8n, postiz },
  });
}
