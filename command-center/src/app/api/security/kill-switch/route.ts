import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isAllowedAdminEmail, verifyBreakglassToken } from "@/lib/auth-guards";
import { getClientIp } from "@/lib/api-guards";
import {
  getSecurityState,
  transitionSecurityMode,
  validateKillSwitchTransition,
} from "@/lib/kill-switch";

async function resolveActor(req: Request): Promise<string | null> {
  if (verifyBreakglassToken(req.headers.get("authorization"))) {
    return "breakglass-cli";
  }
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (email && isAllowedAdminEmail(email)) {
    return email;
  }
  return null;
}

export async function GET(req: Request) {
  const actor = await resolveActor(req);
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const state = await getSecurityState();
  return NextResponse.json(state);
}

export async function POST(req: Request) {
  const actor = await resolveActor(req);
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { mode?: string; reason?: string; confirmPhrase?: string };
  try {
    body = (await req.json()) as {
      mode?: string;
      reason?: string;
      confirmPhrase?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validation = validateKillSwitchTransition({
    targetMode: body.mode ?? "",
    reason: body.reason ?? "",
    confirmPhrase: body.confirmPhrase ?? "",
  });
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const updated = await transitionSecurityMode({
    targetMode: validation.mode,
    reason: validation.reason,
    actor,
    sourceIp: getClientIp(req),
  });

  return NextResponse.json(updated);
}
