import net from "node:net";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isAllowedAdminEmail } from "@/lib/auth-guards";
import {
  getSecurityState,
  isMutationBlocked,
  type SecurityState,
} from "@/lib/kill-switch";

export function getClientIp(req: Request): string | null {
  const realIp = req.headers.get("x-real-ip");
  const forwarded = req.headers.get("x-forwarded-for");
  const candidate = (realIp || forwarded?.split(",")[0] || "").trim();
  if (!candidate) return null;
  const cleaned = candidate.replace(/^\[|\]$/g, "");
  return net.isIP(cleaned) !== 0 ? cleaned : null;
}

export type AdminApiGuardResult =
  | {
      ok: true;
      email: string;
      securityState: SecurityState;
      sourceIp: string | null;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function requireAdminApi(
  req: Request,
  options: { allowContainment?: boolean } = {}
): Promise<AdminApiGuardResult> {
  const sourceIp = getClientIp(req);
  const securityState = await getSecurityState();

  if (securityState.mode === "LOCKDOWN") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "System is in LOCKDOWN mode" },
        { status: 503 }
      ),
    };
  }

  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (!email) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!isAllowedAdminEmail(email)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  if (!options.allowContainment && isMutationBlocked(securityState.mode)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Mutations blocked while in ${securityState.mode} mode` },
        { status: 423 }
      ),
    };
  }

  return { ok: true, email, securityState, sourceIp };
}
