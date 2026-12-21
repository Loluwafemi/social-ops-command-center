"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

interface MetricSnapshot {
  id: number;
  post_id: string;
  platform: string;
  views: number;
  likes: number;
  comments_count: number;
  replies_sent: number;
  monetization_status: "ELIGIBLE" | "LIMITED" | "INELIGIBLE" | "N_A";
  recorded_at: string;
}

interface MetricsResponse {
  snapshots: MetricSnapshot[];
  totals: {
    views: number;
    likes: number;
    replies_sent: number;
    scheduled_videos: number;
    connected_channels: number;
  };
}

function MonetizationBadge({
  status,
}: {
  status: MetricSnapshot["monetization_status"];
}) {
  const cls =
    status === "ELIGIBLE"
      ? "border-nominal/50 bg-nominal/15 text-nominal"
      : status === "LIMITED"
        ? "border-warning/60 bg-warning/15 text-warning"
        : status === "INELIGIBLE"
          ? "border-wine bg-wine/25 text-primary"
          : "border-grid bg-elevated text-muted";

  return (
    <span
      className={`inline-block rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${cls}`}
    >
      {status}
    </span>
  );
}

export function OverviewClient() {
  const [data, setData] = useState<MetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/metrics");
      if (res.ok) {
        setData((await res.json()) as MetricsResponse);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const totals = data?.totals ?? {
    views: 0,
    likes: 0,
    replies_sent: 0,
    scheduled_videos: 0,
    connected_channels: 0,
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "SCHEDULED VIDEOS", value: totals.scheduled_videos },
          { label: "CONNECTED CHANNELS", value: totals.connected_channels },
          { label: "TOTAL VIEWS", value: totals.views.toLocaleString() },
          { label: "TOTAL LIKES", value: totals.likes.toLocaleString() },
          { label: "REPLIES SENT", value: totals.replies_sent.toLocaleString() },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-sm border border-grid bg-tactical p-4"
          >
            <div className="font-mono text-[11px] uppercase tracking-wider text-muted">
              {kpi.label}
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-primary">
              {loading ? "—" : kpi.value}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-sm border border-grid bg-tactical">
        <div className="flex items-center justify-between border-b border-grid px-4 py-3">
          <div className="font-mono text-xs uppercase tracking-wider text-primary">
            RECENT POST TELEMETRY & MONETIZATION
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-sm border border-grid bg-elevated px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-muted hover:border-wine hover:text-primary"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-grid bg-elevated/60 font-mono text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-2.5">Platform</th>
                <th className="px-4 py-2.5">Post ID</th>
                <th className="px-4 py-2.5">Views</th>
                <th className="px-4 py-2.5">Likes</th>
                <th className="px-4 py-2.5">Replies</th>
                <th className="px-4 py-2.5">Monetization</th>
                <th className="px-4 py-2.5">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-grid">
              {!data || data.snapshots.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-6 text-center text-muted"
                  >
                    No metrics snapshots recorded yet. Connect a channel and
                    schedule a video to start collecting telemetry.
                  </td>
                </tr>
              ) : (
                data.snapshots.map((row) => (
                  <tr key={row.id} className="hover:bg-elevated/40">
                    <td className="px-4 py-2.5 font-mono uppercase text-primary">
                      {row.platform}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-muted">
                      {row.post_id}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-primary">
                      {Number(row.views).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-primary">
                      {Number(row.likes).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-primary">
                      {row.replies_sent}
                    </td>
                    <td className="px-4 py-2.5">
                      <MonetizationBadge status={row.monetization_status} />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-muted">
                      {new Date(row.recorded_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
