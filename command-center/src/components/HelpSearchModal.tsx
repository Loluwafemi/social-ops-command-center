"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, RotateCcw, Search } from "lucide-react";
import { TacticalModal } from "@/components/TacticalModal";
import { useToast } from "@/components/ToastProvider";
import {
  getOAuthCallbackUrl,
  OAUTH_CALLBACK_PLATFORMS,
  searchHelpArticles,
  type HelpCategory,
} from "@/lib/help-content";

interface HelpSearchModalProps {
  open: boolean;
  onClose: () => void;
  onReplayTour?: () => void;
}

const CATEGORIES: HelpCategory[] = [
  "All",
  "Channels",
  "Queue",
  "Security",
  "Analytics",
];

export function HelpSearchModal({
  open,
  onClose,
  onReplayTour,
}: HelpSearchModalProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<HelpCategory>("All");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const { pushToast } = useToast();

  const origin =
    typeof window !== "undefined" ? window.location.origin : undefined;

  const articles = useMemo(
    () => searchHelpArticles(query, category),
    [query, category]
  );

  const handleCopy = async (platformId: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(platformId);
      pushToast("SYS_OK", `Copied ${platformId} callback URL`);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      pushToast("AUTH_ERR", "Clipboard permission denied");
    }
  };

  return (
    <TacticalModal
      open={open}
      onClose={onClose}
      title="Command Center Help & Guides"
      subtitle="Search setup instructions, copy OAuth callback URLs, or replay this page's walkthrough."
      badge="HELP_INDEX"
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search OAuth, Kill Switch, monetization, scheduling..."
              autoFocus
              className="w-full rounded-sm border border-grid bg-elevated py-2 pl-9 pr-3 text-sm text-primary placeholder:text-muted/60 focus:border-wine focus:outline-none"
            />
          </div>
          {onReplayTour ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayTour();
              }}
              className="inline-flex items-center gap-1.5 rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs uppercase tracking-wider text-primary transition-colors hover:border-wine"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Replay Page Tour
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-sm border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                category === cat
                  ? "border-wine bg-wine/25 text-primary"
                  : "border-grid bg-elevated text-muted hover:text-primary"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
          {articles.length === 0 ? (
            <p className="border border-grid bg-elevated p-4 text-center text-sm text-muted">
              No matching help articles found.
            </p>
          ) : (
            articles.map((article) => (
              <div
                key={article.id}
                className="space-y-2 rounded-sm border border-grid bg-elevated/60 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-primary">
                    {article.title}
                  </h3>
                  <span className="shrink-0 border border-grid bg-obsidian px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted">
                    {article.category}
                  </span>
                </div>
                <p className="text-xs text-muted">{article.summary}</p>
                <ol className="list-inside list-decimal space-y-1 text-xs text-primary/90">
                  {article.steps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ol>
              </div>
            ))
          )}
        </div>

        <div className="space-y-2 border-t border-grid pt-3">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
            OAuth Callback URLs (Copy into Developer Portals)
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {OAUTH_CALLBACK_PLATFORMS.map((p) => {
              const url = getOAuthCallbackUrl(p.id, origin);
              const isCopied = copiedId === p.id;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-sm border border-grid bg-obsidian px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase text-muted">
                      {p.label}
                    </div>
                    <div className="truncate font-mono text-[11px] text-primary">
                      {url}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(p.id, url)}
                    className="shrink-0 rounded-sm border border-grid bg-elevated p-1 text-muted hover:border-wine hover:text-primary"
                    aria-label={`Copy ${p.label} callback URL`}
                  >
                    {isCopied ? (
                      <Check className="h-3.5 w-3.5 text-nominal" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </TacticalModal>
  );
}
