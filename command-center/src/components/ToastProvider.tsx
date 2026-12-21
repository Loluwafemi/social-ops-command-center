"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { X } from "lucide-react";

export type ToastPrefix =
  | "SYS_OK"
  | "AUTH_ERR"
  | "QUEUE_DEPLOYED"
  | "CHANNEL_LINKED"
  | "KILL_SWITCH";

interface ToastItem {
  id: string;
  prefix: ToastPrefix;
  message: string;
}

interface ToastContextValue {
  pushToast: (prefix: ToastPrefix, message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (prefix: ToastPrefix, message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-4), { id, prefix, message }]);
      setTimeout(() => {
        dismiss(id);
      }, 4000);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((toast) => {
          const isNominal =
            toast.prefix === "SYS_OK" || toast.prefix === "CHANNEL_LINKED";
          return (
            <div
              key={toast.id}
              className="pointer-events-auto relative overflow-hidden rounded-sm border border-grid bg-tactical/95 p-3 shadow-wine backdrop-blur-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <span
                    className={`font-mono text-[11px] uppercase tracking-wider ${
                      isNominal ? "text-nominal" : "text-warning"
                    }`}
                  >
                    [{toast.prefix}]
                  </span>
                  <p className="text-xs leading-relaxed text-primary">
                    {toast.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="text-muted hover:text-primary"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 h-0.5 w-full bg-elevated">
                <div className="h-full w-full bg-wine animate-toast-drain" />
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
