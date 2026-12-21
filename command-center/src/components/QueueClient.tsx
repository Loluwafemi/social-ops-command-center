"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TacticalModal } from "@/components/TacticalModal";
import { useToast } from "@/components/ToastProvider";

interface QueueItem {
  id: string;
  title: string;
  video_url: string;
  caption: string | null;
  platforms: string[];
  scheduled_at: string | null;
  status: "DRAFT" | "SCHEDULED" | "PROCESSING" | "PUBLISHED" | "FAILED";
  error_log: string | null;
  created_at: string;
}

const ALL_PLATFORMS = ["youtube", "instagram", "facebook", "tiktok", "x"];

export function QueueClient() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [platforms, setPlatforms] = useState<string[]>(["youtube"]);
  const [scheduledAt, setScheduledAt] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "SCHEDULED">("SCHEDULED");
  const [busy, setBusy] = useState(false);
  const { pushToast } = useToast();

  const load = async () => {
    const res = await fetch("/api/queue");
    if (res.ok) {
      const data = (await res.json()) as { items: QueueItem[] };
      setItems(data.items);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const togglePlatform = (p: string) => {
    setPlatforms((prev) =>
      prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          video_url: videoUrl,
          caption,
          platforms,
          scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
          status,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        pushToast("AUTH_ERR", data.error ?? "Failed to deploy queue job");
        return;
      }
      pushToast("QUEUE_DEPLOYED", `Queued "${title}" (${status})`);
      setModalOpen(false);
      setTitle("");
      setVideoUrl("");
      setCaption("");
      setScheduledAt("");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/queue?id=${encodeURIComponent(deleteId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        pushToast("AUTH_ERR", data.error ?? "Failed to purge queue item");
        return;
      }
      pushToast("SYS_OK", "Queue item purged");
      setDeleteId(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine hover:bg-wine-hover"
        >
          <Plus className="h-3.5 w-3.5" />
          Deploy Job
        </button>
      </div>

      <div className="overflow-x-auto rounded-sm border border-grid bg-tactical">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-grid bg-elevated/60 font-mono text-[11px] uppercase tracking-wider text-muted">
            <tr>
              <th className="px-4 py-2.5">Title</th>
              <th className="px-4 py-2.5">Platforms</th>
              <th className="px-4 py-2.5">Scheduled</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-grid">
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted">
                  No queued videos yet. Click Deploy Job to schedule your first
                  multi-platform release.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-elevated/40">
                  <td className="px-4 py-3">
                    <div className="font-medium text-primary">{item.title}</div>
                    <div className="max-w-xs truncate font-mono text-[11px] text-muted">
                      {item.video_url}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {item.platforms.map((p) => (
                        <span
                          key={p}
                          className="rounded-sm border border-grid bg-elevated px-1.5 py-0.5 font-mono text-[10px] uppercase text-primary"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-muted">
                    {item.scheduled_at
                      ? new Date(item.scheduled_at).toLocaleString()
                      : "Immediate / Draft"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                        item.status === "PUBLISHED"
                          ? "border-nominal/50 bg-nominal/15 text-nominal"
                          : item.status === "SCHEDULED"
                            ? "border-warning/60 bg-warning/15 text-warning"
                            : item.status === "FAILED"
                              ? "border-wine bg-wine/25 text-primary"
                              : "border-grid bg-elevated text-muted"
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setDeleteId(item.id)}
                      aria-label={`Purge ${item.title}`}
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
        title="Deploy Publishing Job"
        subtitle="Paste a public HTTPS video URL and choose target platforms."
        badge="QUEUE_DEPLOY"
      >
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <div className="space-y-1">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Product launch teaser #1"
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 text-sm text-primary focus:border-wine focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Public HTTPS Video URL (SSRF-Checked)
            </label>
            <input
              type="url"
              required
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://cdn.yourdomain.com/videos/clip.mp4"
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Caption
            </label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 text-sm text-primary focus:border-wine focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Target Platforms
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => togglePlatform(p)}
                  className={`rounded-sm border px-2.5 py-1 font-mono text-xs uppercase tracking-wider ${
                    platforms.includes(p)
                      ? "border-wine bg-wine/25 text-primary"
                      : "border-grid bg-elevated text-muted"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="block font-mono text-xs uppercase tracking-wider text-muted">
                Schedule Time
              </label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-xs uppercase tracking-wider text-muted">
                Initial Status
              </label>
              <select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "DRAFT" | "SCHEDULED")
                }
                className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
              >
                <option value="SCHEDULED">SCHEDULED</option>
                <option value="DRAFT">DRAFT</option>
              </select>
            </div>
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
              disabled={busy || platforms.length === 0}
              className="rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine hover:bg-wine-hover disabled:opacity-40"
            >
              {busy ? "DEPLOYING..." : "Deploy Job"}
            </button>
          </div>
        </form>
      </TacticalModal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        title="Purge Queue Item"
        description="This permanently removes the scheduled video job from content_queue."
        confirmLabel="Purge Item"
        busy={busy}
      />
    </div>
  );
}
