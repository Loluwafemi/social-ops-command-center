"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";
import type { SecurityMode } from "@/lib/kill-switch";

interface KillSwitchBannerProps {
  mode: SecurityMode;
  reason?: string | null;
  onOpenModal?: () => void;
}

export function KillSwitchBanner({
  mode,
  reason,
  onOpenModal,
}: KillSwitchBannerProps) {
  if (mode === "NOMINAL") return null;

  const isLockdown = mode === "LOCKDOWN";

  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5 ${
        isLockdown
          ? "border-wine bg-wine/30 text-primary"
          : "border-warning/60 bg-warning/15 text-primary"
      }`}
    >
      <div className="flex items-center gap-2.5">
        <ShieldAlert
          className={`h-4 w-4 shrink-0 ${
            isLockdown ? "text-primary" : "text-warning"
          }`}
        />
        <span className="font-mono text-xs uppercase tracking-wider">
          SECURITY MODE: {mode}
        </span>
        {reason ? (
          <span className="text-xs text-muted">— {reason}</span>
        ) : null}
      </div>
      {onOpenModal ? (
        <button
          type="button"
          onClick={onOpenModal}
          className="rounded-sm border border-grid bg-obsidian px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-primary hover:border-wine"
        >
          Manage Kill Switch
        </button>
      ) : null}
    </div>
  );
}
