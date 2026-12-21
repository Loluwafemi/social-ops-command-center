"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { TacticalModal } from "@/components/TacticalModal";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  requiredPhrase?: string;
  busy?: boolean;
  children?: React.ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm Action",
  cancelLabel = "Cancel",
  requiredPhrase,
  busy = false,
  children,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);

  const phraseMatched =
    !requiredPhrase || typed.trim() === requiredPhrase.trim();

  return (
    <TacticalModal
      open={open}
      onClose={onClose}
      title={title}
      badge="CONFIRM_REQUIRED"
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 border border-wine/40 bg-wine/10 p-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <p className="text-sm leading-relaxed text-primary">{description}</p>
        </div>

        {children}

        {requiredPhrase ? (
          <div className="space-y-1.5">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Type <span className="text-primary">{requiredPhrase}</span> to
              confirm
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requiredPhrase}
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-sm text-primary placeholder:text-muted/50 focus:border-wine focus:outline-none"
            />
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-sm border border-grid bg-elevated px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-muted transition-colors hover:text-primary disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={busy || !phraseMatched}
            className="rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine transition-colors hover:bg-wine-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "EXECUTING..." : confirmLabel}
          </button>
        </div>
      </div>
    </TacticalModal>
  );
}
