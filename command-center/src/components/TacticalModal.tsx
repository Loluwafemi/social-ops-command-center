"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

interface TacticalModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badge?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function TacticalModal({
  open,
  onClose,
  title,
  subtitle,
  badge,
  maxWidthClass = "max-w-xl",
  children,
}: TacticalModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-sm border border-grid bg-tactical shadow-wine`}
      >
        <div className="h-1 w-full bg-wine shadow-wine" />
        <div className="flex items-start justify-between border-b border-grid px-5 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {badge ? (
                <span className="border border-wine/60 bg-wine/20 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-primary">
                  {badge}
                </span>
              ) : null}
              <h2 className="text-base font-semibold tracking-tight text-primary">
                {title}
              </h2>
            </div>
            {subtitle ? (
              <p className="text-xs text-muted">{subtitle}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-sm border border-grid bg-elevated p-1.5 text-muted transition-colors hover:border-wine hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
