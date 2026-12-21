import { query } from "@/lib/db";
import { bumpSessionRevokedAtMs } from "@/lib/redis";

export type SecurityMode = "NOMINAL" | "CONTAINMENT" | "LOCKDOWN";

export type AuditEventType =
  | "KILL_SWITCH_ARMED"
  | "CONTAINMENT_ENABLED"
  | "LOCKDOWN_ENABLED"
  | "DISARM_ATTEMPT"
  | "SESSIONS_REVOKED"
  | "AUTH_DENIED"
  | "SSRF_BLOCKED";

export interface SecurityState {
  id: number;
  mode: SecurityMode;
  reason: string | null;
  triggered_by: string | null;
  sessions_revoked_at: string | null;
  updated_at: string;
}

export function isMutationBlocked(mode: SecurityMode): boolean {
  return mode === "CONTAINMENT" || mode === "LOCKDOWN";
}

export function isRouteBlockedInLockdown(pathname: string): boolean {
  const allowedPrefixes = [
    "/login",
    "/api/auth",
    "/api/security/kill-switch",
    "/_next",
    "/favicon.ico",
  ];
  return !allowedPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function validateKillSwitchTransition(input: {
  targetMode: string;
  reason: string;
  confirmPhrase: string;
}):
  | { ok: true; mode: SecurityMode; reason: string }
  | { ok: false; error: string } {
  const { targetMode, reason, confirmPhrase } = input;
  if (
    targetMode !== "NOMINAL" &&
    targetMode !== "CONTAINMENT" &&
    targetMode !== "LOCKDOWN"
  ) {
    return { ok: false, error: "Invalid target security mode" };
  }
  const trimmedReason = (reason ?? "").trim();
  if (trimmedReason.length < 3) {
    return { ok: false, error: "A reason of at least 3 characters is required" };
  }
  if ((confirmPhrase ?? "").trim() !== targetMode) {
    return {
      ok: false,
      error: `confirmPhrase must exactly match '${targetMode}'`,
    };
  }
  return { ok: true, mode: targetMode, reason: trimmedReason };
}

export async function getSecurityState(): Promise<SecurityState> {
  const res = await query<SecurityState>(
    `SELECT id, mode, reason, triggered_by, sessions_revoked_at, updated_at
     FROM security_state
     WHERE id = 1`
  );
  if (res.rows.length === 0) {
    return {
      id: 1,
      mode: "NOMINAL",
      reason: "Default fallback",
      triggered_by: "system",
      sessions_revoked_at: null,
      updated_at: new Date().toISOString(),
    };
  }
  return res.rows[0];
}

export async function logSecurityAuditEvent(params: {
  eventType: AuditEventType;
  actor: string;
  sourceIp?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await query(
    `INSERT INTO security_audit_log (event_type, actor, source_ip, metadata)
     VALUES ($1, $2, $3::inet, $4::jsonb)`,
    [
      params.eventType,
      params.actor,
      params.sourceIp ?? null,
      JSON.stringify(params.metadata ?? {}),
    ]
  );
}

async function controlDockerContainer(
  containerName: string,
  action: "stop" | "start"
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const dockerHost = process.env.DOCKER_HOST || "http://docker-socket-proxy:2375";
  const baseUrl = dockerHost.replace(/^tcp:\/\//, "http://").replace(/\/$/, "");
  try {
    const res = await fetch(`${baseUrl}/containers/${containerName}/${action}`, {
      method: "POST",
      signal: AbortSignal.timeout(5000),
    });
    // 204 = success, 304 = already stopped/started
    if (res.status === 204 || res.status === 304) {
      return { ok: true, status: res.status };
    }
    return { ok: false, status: res.status, error: `HTTP ${res.status}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Docker proxy request failed",
    };
  }
}

async function dispatchSecurityAlert(message: string): Promise<void> {
  const webhookUrl = process.env.SECURITY_WEBHOOK_URL;
  if (webhookUrl && webhookUrl.startsWith("https://")) {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: message, timestamp: new Date().toISOString() }),
      signal: AbortSignal.timeout(4000),
    }).catch(() => undefined);
  }

  const tgToken = process.env.TELEGRAM_BOT_TOKEN;
  const tgChatId = process.env.TELEGRAM_CHAT_ID;
  if (
    tgToken &&
    tgChatId &&
    !tgToken.startsWith("optional_") &&
    !tgChatId.startsWith("optional_")
  ) {
    await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: tgChatId, text: message }),
      signal: AbortSignal.timeout(4000),
    }).catch(() => undefined);
  }
}

export async function transitionSecurityMode(params: {
  targetMode: SecurityMode;
  reason: string;
  actor: string;
  sourceIp?: string | null;
}): Promise<SecurityState> {
  const { targetMode, reason, actor, sourceIp } = params;
  const now = new Date();
  const revokedAt = targetMode === "LOCKDOWN" ? now : null;

  const res = await query<SecurityState>(
    `UPDATE security_state
     SET mode = $1,
         reason = $2,
         triggered_by = $3,
         sessions_revoked_at = COALESCE($4, sessions_revoked_at),
         updated_at = NOW()
     WHERE id = 1
     RETURNING id, mode, reason, triggered_by, sessions_revoked_at, updated_at`,
    [targetMode, reason, actor, revokedAt]
  );

  const dockerResults: Record<string, unknown> = {};
  if (targetMode === "CONTAINMENT") {
    dockerResults.ops_n8n = await controlDockerContainer("ops_n8n", "stop");
    await logSecurityAuditEvent({
      eventType: "CONTAINMENT_ENABLED",
      actor,
      sourceIp,
      metadata: { reason, dockerResults },
    });
  } else if (targetMode === "LOCKDOWN") {
    dockerResults.ops_n8n = await controlDockerContainer("ops_n8n", "stop");
    dockerResults.ops_postiz = await controlDockerContainer("ops_postiz", "stop");
    await bumpSessionRevokedAtMs(now.getTime()).catch(() => undefined);
    await logSecurityAuditEvent({
      eventType: "LOCKDOWN_ENABLED",
      actor,
      sourceIp,
      metadata: { reason, dockerResults },
    });
    await logSecurityAuditEvent({
      eventType: "SESSIONS_REVOKED",
      actor,
      sourceIp,
      metadata: { revokedAt: now.toISOString() },
    });
  } else {
    dockerResults.ops_n8n = await controlDockerContainer("ops_n8n", "start");
    dockerResults.ops_postiz = await controlDockerContainer("ops_postiz", "start");
    await logSecurityAuditEvent({
      eventType: "DISARM_ATTEMPT",
      actor,
      sourceIp,
      metadata: { reason, result: "DISARMED_TO_NOMINAL", dockerResults },
    });
  }

  await dispatchSecurityAlert(
    `[SOCIAL OPS KILL SWITCH] Mode -> ${targetMode} | Actor: ${actor} | Reason: ${reason}`
  );

  return res.rows[0];
}
