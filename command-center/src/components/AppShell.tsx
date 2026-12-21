"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  HelpCircle,
  KeyRound,
  ListVideo,
  MessageSquareText,
  Settings,
  ShieldAlert,
} from "lucide-react";
import { GuideTour } from "@/components/GuideTour";
import { HelpButton } from "@/components/HelpButton";
import { KillSwitchBanner } from "@/components/KillSwitchBanner";
import { KillSwitchModal } from "@/components/KillSwitchModal";
import { GUIDE_TOURS, PAGE_SUBTITLES } from "@/lib/help-content";
import type { SecurityMode } from "@/lib/kill-switch";

interface AppShellProps {
  title: string;
  userEmail: string;
  initialSecurityMode: SecurityMode;
  securityReason?: string | null;
  tourId?: keyof typeof GUIDE_TOURS;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Activity },
  { href: "/queue", label: "Queue", icon: ListVideo },
  { href: "/moderation", label: "Moderation", icon: MessageSquareText },
  { href: "/channels", label: "Channels", icon: KeyRound },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  title,
  userEmail,
  initialSecurityMode,
  securityReason,
  tourId,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [mode, setMode] = useState<SecurityMode>(initialSecurityMode);
  const [killModalOpen, setKillModalOpen] = useState(false);
  const [replayTourOpen, setReplayTourOpen] = useState(false);

  const subtitle =
    PAGE_SUBTITLES[pathname] ??
    "Manage social automation, moderation, and security.";

  const activeTourId =
    tourId ??
    (pathname === "/"
      ? "tour_dashboard"
      : pathname === "/channels"
        ? "tour_channels"
        : pathname === "/moderation"
          ? "tour_moderation"
          : undefined);

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="w-full shrink-0 border-b border-grid bg-tactical/90 md:w-60 md:border-b-0 md:border-r">
        <div className="flex h-14 items-center gap-2 border-b border-grid px-4">
          <span className="h-2.5 w-2.5 rounded-sm bg-wine shadow-wine" />
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
            SOCIAL_OPS // CC
          </span>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-2 md:flex-col">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-sm border px-3 py-2 font-mono text-xs uppercase tracking-wider transition-colors ${
                  active
                    ? "border-wine bg-wine/20 text-primary shadow-wine"
                    : "border-transparent text-muted hover:border-grid hover:bg-elevated hover:text-primary"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden border-t border-grid p-4 md:mt-auto md:block">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">
            OPERATOR
          </div>
          <div className="mt-1 truncate font-mono text-xs text-primary">
            {userEmail}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 flex-wrap items-center justify-between gap-3 border-b border-grid bg-tactical/85 px-4 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider ${
                mode === "NOMINAL"
                  ? "border-nominal/50 bg-nominal/10 text-nominal shadow-nominal"
                  : mode === "CONTAINMENT"
                    ? "border-warning/60 bg-warning/15 text-warning"
                    : "border-wine bg-wine/30 text-primary shadow-wine"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  mode === "NOMINAL"
                    ? "bg-nominal"
                    : mode === "CONTAINMENT"
                      ? "bg-warning"
                      : "bg-wine"
                }`}
              />
              {mode}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <HelpButton
              onReplayTour={
                activeTourId ? () => setReplayTourOpen(true) : undefined
              }
            />
            <button
              type="button"
              onClick={() => setKillModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-sm border border-wine bg-wine px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-primary shadow-wine transition-colors hover:bg-wine-hover"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              [ KILL SWITCH ]
            </button>
          </div>
        </header>

        <KillSwitchBanner
          mode={mode}
          reason={securityReason}
          onOpenModal={() => setKillModalOpen(true)}
        />

        <main className="flex-1 p-5 md:p-6">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-grid pb-4">
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-primary">
                {title}
              </h1>
              <p className="text-sm text-muted">{subtitle}</p>
            </div>

            {activeTourId ? (
              <button
                type="button"
                onClick={() => setReplayTourOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-sm border border-grid bg-elevated px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-muted transition-colors hover:border-wine hover:text-primary"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                How this works
              </button>
            ) : null}
          </div>

          {children}
        </main>
      </div>

      <KillSwitchModal
        open={killModalOpen}
        onClose={() => setKillModalOpen(false)}
        currentMode={mode}
        onModeChanged={(next) => setMode(next)}
      />

      {activeTourId ? (
        <GuideTour
          tourId={activeTourId}
          forceOpen={replayTourOpen}
          onCloseForce={() => setReplayTourOpen(false)}
        />
      ) : null}
    </div>
  );
}
