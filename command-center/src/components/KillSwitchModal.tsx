"use client";

import React, { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TacticalModal } from "@/components/TacticalModal";
import { useToast } from "@/components/ToastProvider";
import type { SecurityMode } from "@/lib/kill-switch";

interface KillSwitchModalProps {
  open: boolean;
  onClose: () => void;
  currentMode: SecurityMode;
  onModeChanged?: (nextMode: SecurityMode) => void;
}

export function KillSwitchModal({
  open,
  onClose,
  currentMode,
  onModeChanged,
}: KillSwitchModalProps) {
  const [targetMode, setTargetMode] = useState<SecurityMode>(
    currentMode === "NOMINAL" ? "CONTAINMENT" : "NOMINAL"
  );
  const [reason, setReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { pushToast } = useToast();

  const executeTransition = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/security/kill-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: targetMode,
          reason: reason.trim(),
          confirmPhrase: targetMode,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        mode?: SecurityMode;
      };
      if (!res.ok) {
        pushToast("AUTH_ERR", data.error ?? "Kill Switch transition failed");
        return;
      }
      pushToast("KILL_SWITCH", `Security mode transitioned to ${targetMode}`);
      setConfirmOpen(false);
      setReason("");
      onModeChanged?.(targetMode);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <TacticalModal
        open={open}
        onClose={onClose}
        title="3-Tier Emergency Kill Switch"
        subtitle={`Current security posture: ${currentMode}`}
        badge="KILL_SWITCH"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="grid gap-2">
            {(
              [
                {
                  mode: "CONTAINMENT" as const,
                  desc: "Stops n8n automation and blocks outgoing mutations. Keeps read-only dashboards open.",
                },
                {
                  mode: "LOCKDOWN" as const,
                  desc: "Stops n8n and Postiz, revokes all active sessions, and locks all routes.",
                },
                {
                  mode: "NOMINAL" as const,
                  desc: "Restores normal operations and restarts automation containers (requires reason).",
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.mode}
                type="button"
                onClick={() => setTargetMode(opt.mode)}
                className={`rounded-sm border p-3 text-left transition-colors ${
                  targetMode === opt.mode
                    ? "border-wine bg-wine/20"
                    : "border-grid bg-elevated/60 hover:border-muted"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-wider text-primary">
                    {opt.mode}
                  </span>
                  {currentMode === opt.mode ? (
                    <span className="font-mono text-[10px] uppercase text-nominal">
                      ACTIVE
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-muted">{opt.desc}</p>
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Incident / Audit Reason (Required)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Suspicious OAuth activity or planned maintenance"
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 text-sm text-primary placeholder:text-muted/50 focus:border-wine focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-grid pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-sm border border-grid bg-elevated px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-muted hover:text-primary"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={reason.trim().length < 3}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine transition-colors hover:bg-wine-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Proceed to {targetMode}
            </button>
          </div>
        </div>
      </TacticalModal>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={executeTransition}
        title={`Confirm ${targetMode}`}
        description={`This will immediately transition the Command Center to ${targetMode} and log the event to security_audit_log.`}
        confirmLabel={`Engage ${targetMode}`}
        requiredPhrase={targetMode}
        busy={busy}
      />
    </>
  );
}
