"use client";

import React, { useEffect, useState } from "react";
import { TacticalModal } from "@/components/TacticalModal";
import { GUIDE_TOURS, type GuideStep } from "@/lib/help-content";

interface GuideTourProps {
  tourId: keyof typeof GUIDE_TOURS;
  forceOpen?: boolean;
  onCloseForce?: () => void;
}

function StepIllustration({ type }: { type: GuideStep["illustration"] }) {
  return (
    <div className="flex h-28 w-full items-center justify-center rounded-sm border border-grid bg-obsidian/90 p-3">
      <svg
        viewBox="0 0 280 84"
        className="h-full w-full max-w-[260px]"
        aria-hidden="true"
      >
        <rect
          x="4"
          y="6"
          width="272"
          height="72"
          rx="2"
          fill="#121215"
          stroke="#27272A"
        />
        <rect x="4" y="6" width="272" height="3" fill="#7F1D1D" />
        {type === "status" || type === "verify" ? (
          <>
            <circle cx="34" cy="42" r="10" fill="#10B981" fillOpacity="0.2" stroke="#10B981" />
            <circle cx="34" cy="42" r="4" fill="#10B981" />
            <rect x="56" y="32" width="110" height="8" rx="1" fill="#27272A" />
            <rect x="56" y="46" width="76" height="6" rx="1" fill="#1C1C21" />
            <rect x="194" y="30" width="66" height="22" rx="1" fill="#7F1D1D" />
          </>
        ) : type === "channels" || type === "callback" || type === "encrypt" ? (
          <>
            <rect x="20" y="24" width="68" height="36" rx="2" fill="#1C1C21" stroke="#27272A" />
            <rect x="106" y="24" width="68" height="36" rx="2" fill="#1C1C21" stroke="#7F1D1D" />
            <rect x="192" y="24" width="68" height="36" rx="2" fill="#1C1C21" stroke="#10B981" />
            <path d="M88 42 H106 M174 42 H192" stroke="#A1A1AA" strokeDasharray="3 2" />
          </>
        ) : (
          <>
            <rect x="20" y="24" width="150" height="12" rx="1" fill="#1C1C21" stroke="#27272A" />
            <rect x="20" y="44" width="110" height="12" rx="1" fill="#1C1C21" stroke="#27272A" />
            <rect x="192" y="24" width="68" height="32" rx="2" fill="#7F1D1D" fillOpacity="0.25" stroke="#7F1D1D" />
          </>
        )}
      </svg>
    </div>
  );
}

export function GuideTour({
  tourId,
  forceOpen = false,
  onCloseForce,
}: GuideTourProps) {
  const tour = GUIDE_TOURS[tourId];
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  const storageKey = `ops:dismissed_guide:${tourId}`;

  useEffect(() => {
    if (forceOpen) {
      setStepIndex(0);
      setOpen(true);
      return;
    }
    try {
      const dismissedLocal = window.localStorage.getItem(storageKey);
      if (!dismissedLocal) {
        setOpen(true);
      }
    } catch {
      setOpen(true);
    }
  }, [forceOpen, storageKey]);

  if (!tour) return null;

  const persistDismissal = async (markCompleted: boolean) => {
    if (dontShowAgain || markCompleted) {
      try {
        window.localStorage.setItem(storageKey, "1");
      } catch {
        // ignore storage errors
      }
      await fetch("/api/user-preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          markCompleted
            ? { completeGuide: tourId, dismissGuide: dontShowAgain ? tourId : undefined }
            : { dismissGuide: tourId }
        ),
      }).catch(() => undefined);
    }
    setOpen(false);
    onCloseForce?.();
  };

  const step = tour.steps[stepIndex];
  const isLast = stepIndex === tour.steps.length - 1;

  return (
    <TacticalModal
      open={open}
      onClose={() => void persistDismissal(false)}
      title={tour.title}
      subtitle={`Step ${stepIndex + 1} of ${tour.steps.length}`}
      badge="GUIDE_TOUR"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <StepIllustration type={step.illustration} />

        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-primary">{step.title}</h3>
          <p className="text-sm leading-relaxed text-muted">
            {step.description}
          </p>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
            className="h-3.5 w-3.5 accent-wine"
          />
          Do not show again
        </label>

        <div className="flex items-center justify-between border-t border-grid pt-3">
          <button
            type="button"
            onClick={() => void persistDismissal(false)}
            className="font-mono text-xs uppercase tracking-wider text-muted hover:text-primary"
          >
            Skip
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              disabled={stepIndex === 0}
              className="rounded-sm border border-grid bg-elevated px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-muted transition-colors hover:text-primary disabled:opacity-40"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  void persistDismissal(true);
                } else {
                  setStepIndex((i) => i + 1);
                }
              }}
              className="rounded-sm border border-wine bg-wine px-4 py-1.5 font-mono text-xs uppercase tracking-wider text-primary shadow-wine transition-colors hover:bg-wine-hover"
            >
              {isLast ? "Continue" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </TacticalModal>
  );
}
