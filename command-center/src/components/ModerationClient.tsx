"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TacticalModal } from "@/components/TacticalModal";
import { useToast } from "@/components/ToastProvider";

interface KeywordRule {
  id: string;
  platform: string;
  keyword: string;
  match_type: "EXACT" | "WORD_BOUNDARY";
  reply_template: string;
  is_active: boolean;
  trigger_count: number;
}

export function ModerationClient() {
  const [rules, setRules] = useState<KeywordRule[]>([]);
  const [processedCount, setProcessedCount] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [platform, setPlatform] = useState("ALL");
  const [keyword, setKeyword] = useState("");
  const [matchType, setMatchType] = useState<"EXACT" | "WORD_BOUNDARY">(
    "WORD_BOUNDARY"
  );
  const [replyTemplate, setReplyTemplate] = useState("");
  const [busy, setBusy] = useState(false);
  const { pushToast } = useToast();

  const load = async () => {
    const res = await fetch("/api/moderation");
    if (res.ok) {
      const data = (await res.json()) as {
        items: KeywordRule[];
        processed_comments_count: number;
      };
      setRules(data.items);
      setProcessedCount(data.processed_comments_count);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/moderation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform,
          keyword,
          match_type: matchType,
          reply_template: replyTemplate,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        pushToast("AUTH_ERR", data.error ?? "Failed to create rule");
        return;
      }
      pushToast("SYS_OK", `Created rule for "${keyword.toLowerCase()}"`);
      setModalOpen(false);
      setKeyword("");
      setReplyTemplate("");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (rule: KeywordRule) => {
    const res = await fetch("/api/moderation", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, is_active: !rule.is_active }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      pushToast("AUTH_ERR", data.error ?? "Failed to update rule");
      return;
    }
    pushToast(
      "SYS_OK",
      `Rule "${rule.keyword}" ${!rule.is_active ? "enabled" : "paused"}`
    );
    await load();
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/moderation?id=${encodeURIComponent(deleteId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        pushToast("AUTH_ERR", data.error ?? "Failed to delete rule");
        return;
      }
      pushToast("SYS_OK", "Keyword rule deleted");
      setDeleteId(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="rounded-sm border border-grid bg-tactical px-3 py-2 font-mono text-xs text-muted">
          DEDUP LOGGED COMMENTS:{" "}
          <span className="text-nominal">{processedCount}</span>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine hover:bg-wine-hover"
        >
          <Plus className="h-3.5 w-3.5" />
          New Keyword Rule
        </button>
      </div>

      <div className="overflow-x-auto rounded-sm border border-grid bg-tactical">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-grid bg-elevated/60 font-mono text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-2.5">Platform</th>
              <th className="px-4 py-2.5">Keyword</th>
              <th className="px-4 py-2.5">Match</th>
              <th className="px-4 py-2.5">Reply Template</th>
              <th className="px-4 py-2.5">Triggers</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-grid">
            {rules.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-muted">
                  No keyword rules configured yet.
                </td>
              </tr>
            ) : (
              rules.map((r) => (
                <tr key={r.id} className="hover:bg-elevated/40">
                  <td className="px-4 py-3 font-mono uppercase text-primary">
                    {r.platform}
                  </td>
                  <td className="px-4 py-3 font-mono text-primary">
                    {r.keyword}
                  </td>
                  <td className="px-4 py-3 font-mono text-muted">
                    {r.match_type}
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-primary">
                    {r.reply_template}
                  </td>
                  <td className="px-4 py-3 font-mono text-primary">
                    {r.trigger_count}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => void handleToggle(r)}
                      className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                        r.is_active
                          ? "border-nominal/50 bg-nominal/15 text-nominal"
                          : "border-grid bg-elevated text-muted"
                      }`}
                    >
                      {r.is_active ? "ACTIVE" : "PAUSED"}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setDeleteId(r.id)}
                      aria-label={`Delete rule ${r.keyword}`}
                      className="rounded-sm border border-grid bg-elevated p-1.5 text-muted hover:border-wine hover:text-primary"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <TacticalModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Keyword Auto-Reply Rule"
        badge="MODERATION_RULE"
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block font-mono text-xs uppercase tracking-wider text-muted">
                Platform
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
              >
                <option value="ALL">ALL</option>
                <option value="youtube">youtube</option>
                <option value="instagram">instagram</option>
                <option value="facebook">facebook</option>
                <option value="tiktok">tiktok</option>
                <option value="x">x</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-xs uppercase tracking-wider text-muted">
                Match Type
              </label>
              <select
                value={matchType}
                onChange={(e) =>
                  setMatchType(e.target.value as "EXACT" | "WORD_BOUNDARY")
                }
                className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
              >
                <option value="WORD_BOUNDARY">WORD_BOUNDARY</option>
                <option value="EXACT">EXACT</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Keyword (stored lowercase)
            </label>
            <input
              type="text"
              required
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="price"
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Reply Template
            </label>
            <textarea
              rows={3}
              required
              value={replyTemplate}
              onChange={(e) => setReplyTemplate(e.target.value)}
              placeholder="Thanks for asking! Check the link in bio for pricing."
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 text-sm text-primary focus:border-wine focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-grid pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-sm border border-grid bg-elevated px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine hover:bg-wine-hover disabled:opacity-40"
            >
              {busy ? "SAVING..." : "Save Rule"}
            </button>
          </div>
        </form>
      </TacticalModal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Delete Keyword Rule"
        description="This permanently deletes the auto-reply rule from keyword_rules."
        confirmLabel="Delete Rule"
        busy={busy}
      />
    </div>
  );
}
