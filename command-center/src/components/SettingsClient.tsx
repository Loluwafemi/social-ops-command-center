"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, ShieldAlert } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { KillSwitchModal } from "@/components/KillSwitchModal";
import { useToast } from "@/components/ToastProvider";
import type { SecurityMode } from "@/lib/kill-switch";

interface AuditLogItem {
  id: number;
  event_type: string;
  actor: string;
  source_ip: string | null;
  created_at: string;
}

interface ServiceHealth {
  postgres: "ONLINE" | "OFFLINE";
  redis: "ONLINE" | "OFFLINE";
  n8n: "ONLINE" | "OFFLINE";
  postiz: "ONLINE" | "OFFLINE";
}

export function SettingsClient({
  initialMode,
}: {
  initialMode: SecurityMode;
}) {
  const [postizKey, setPostizKey] = useState("");
  const [tgToken, setTgToken] = useState("");
  const [tgChatId, setTgChatId] = useState("");
  const [health, setHealth] = useState<ServiceHealth | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [killModalOpen, setKillModalOpen] = useState(false);
  const [revokeConfirmOpen, setRevokeConfirmOpen] = useState(false);
  const [mode, setMode] = useState<SecurityMode>(initialMode);
  const [busy, setBusy] = useState(false);
  const { pushToast } = useToast();

  const load = async () => {
    const [hRes, aRes] = await Promise.all([
      fetch("/api/health/services"),
      fetch("/api/security/audit-log?limit=15"),
    ]);
    if (hRes.ok) {
      const hData = (await hRes.json()) as { services: ServiceHealth };
      setHealth(hData.services);
    }
    if (aRes.ok) {
      const aData = (await aRes.json()) as { items: AuditLogItem[] };
      setAuditLogs(aData.items);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveProviderKey = async (
    provider: "postiz" | "telegram",
    payload: Record<string, string>
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/provider-configs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, ...payload }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        pushToast("AUTH_ERR", data.error ?? `Failed to save ${provider}`);
        return;
      }
      pushToast("SYS_OK", `${provider.toUpperCase()} settings encrypted & saved`);
      setPostizKey("");
      setTgToken("");
      setTgChatId("");
    } finally {
      setBusy(false);
    }
  };

  const handleResetGuides = async () => {
    try {
      for (const k of Object.keys(window.localStorage)) {
        if (k.startsWith("ops:dismissed_guide:")) {
          window.localStorage.removeItem(k);
        }
      }
    } catch {
      // ignore
    }
    await fetch("/api/user-preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resetGuides: true }),
    });
    pushToast("SYS_OK", "All walkthrough guides reset");
  };

  const handleRevokeAll = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/security/kill-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "LOCKDOWN",
          reason: "Manual session revocation from Settings",
          confirmPhrase: "LOCKDOWN",
        }),
      });
      if (res.ok) {
        setMode("LOCKDOWN");
        pushToast("KILL_SWITCH", "All sessions revoked & LOCKDOWN engaged");
      }
      setRevokeConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(["postgres", "redis", "n8n", "postiz"] as const).map((svc) => {
          const st = health?.[svc] ?? "OFFLINE";
          return (
            <div
              key={svc}
              className="rounded-sm border border-grid bg-tactical p-4"
            >
              <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
                SERVICE: {svc}
              </div>
              <div
                className={`mt-2 font-mono text-sm ${
                  st === "ONLINE" ? "text-nominal" : "text-warning"
                }`}
              >
                {health ? st : "CHECKING..."}
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-sm border border-grid bg-tactical p-5">
          <h2 className="font-mono text-xs uppercase tracking-wider text-primary">
            POSTIZ BRIDGE API KEY
          </h2>
          <input
            type="password"
            value={postizKey}
            onChange={(e) => setPostizKey(e.target.value)}
            placeholder="Paste Postiz API Key"
            className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
          />
          <button
            type="button"
            disabled={busy || !postizKey.trim()}
            onClick={() =>
              void saveProviderKey("postiz", { clientSecret: postizKey.trim() })
            }
            className="rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine hover:bg-wine-hover disabled:opacity-40"
          >
            Save Encrypted Postiz Key
          </button>
        </div>

        <div className="space-y-4 rounded-sm border border-grid bg-tactical p-5">
          <h2 className="font-mono text-xs uppercase tracking-wider text-primary">
            TELEGRAM SECURITY & MONETIZATION ALERTS
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="password"
              value={tgToken}
              onChange={(e) => setTgToken(e.target.value)}
              placeholder="Bot Token"
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
            />
            <input
              type="text"
              value={tgChatId}
              onChange={(e) => setTgChatId(e.target.value)}
              placeholder="Chat ID"
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={busy || (!tgToken.trim() && !tgChatId.trim())}
            onClick={() =>
              void saveProviderKey("telegram", {
                clientSecret: tgToken.trim(),
                extraConfig: tgChatId.trim(),
              })
            }
            className="rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine hover:bg-wine-hover disabled:opacity-40"
          >
            Save Encrypted Telegram Config
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-grid bg-tactical p-4">
        <button
          type="button"
          onClick={() => void handleResetGuides()}
          className="inline-flex items-center gap-1.5 rounded-sm border border-grid bg-elevated px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-primary hover:border-wine"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Replay All Onboarding Tours
        </button>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRevokeConfirmOpen(true)}
            className="rounded-sm border border-grid bg-elevated px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-warning hover:border-wine"
          >
            Revoke All Active Sessions
          </button>
          <button
            type="button"
            onClick={() => setKillModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine hover:bg-wine-hover"
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Manage Kill Switch ({mode})
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-sm border border-grid bg-tactical">
        <div className="border-b border-grid px-4 py-3 font-mono text-xs uppercase tracking-wider text-primary">
          SECURITY AUDIT LOG
        </div>
        <table className="w-full text-left text-xs">
          <thead className="border-b border-grid bg-elevated/60 font-mono text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-2.5">Event</th>
              <th className="px-4 py-2.5">Actor</th>
              <th className="px-4 py-2.5">Source IP</th>
              <th className="px-4 py-2.5">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-grid">
            {auditLogs.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-muted">
                  No security audit events recorded yet.
                </td>
              </tr>
            ) : (
              auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-elevated/40">
                  <td className="px-4 py-2.5 font-mono text-warning">
                    {log.event_type}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-primary">
                    {log.actor}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-muted">
                    {log.source_ip ?? "—"}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-muted">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <KillSwitchModal
        open={killModalOpen}
        onClose={() => setKillModalOpen(false)}
        currentMode={mode}
        onModeChanged={(next) => setMode(next)}
      />

      <ConfirmDialog
        open={revokeConfirmOpen}
        onClose={() => setRevokeConfirmOpen(false)}
        onConfirm={handleRevokeAll}
        title="Revoke All Active Sessions"
        description="This bumps the Redis revocation epoch, stops n8n/postiz, and transitions the system to LOCKDOWN."
        confirmLabel="Revoke & Lockdown"
        requiredPhrase="LOCKDOWN"
        busy={busy}
      />
    </div>
  );
}
