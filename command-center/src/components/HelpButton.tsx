"use client";

import React, { useEffect, useState } from "react";
import { HelpSearchModal } from "@/components/HelpSearchModal";

interface HelpButtonProps {
  onReplayTour?: () => void;
}

export function HelpButton({ onReplayTour }: HelpButtonProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === "?" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-sm border border-grid bg-elevated px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-primary transition-colors hover:border-wine"
      >
        [ ? HELP ]
      </button>
      <HelpSearchModal
        open={open}
        onClose={() => setOpen(false)}
        onReplayTour={onReplayTour}
      />
    </>
  );
}
