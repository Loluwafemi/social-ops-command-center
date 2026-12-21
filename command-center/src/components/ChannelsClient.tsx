"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, KeyRound, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { TacticalModal } from "@/components/TacticalModal";
import { useToast } from "@/components/ToastProvider";
import { getOAuthCallbackUrl } from "@/lib/help-content";
import { OAUTH_PROVIDERS, type SocialPlatform } from "@/lib/oauth-providers";

interface ProviderConfigItem {
  provider: string;
  is_configured: boolean;
  client_id_hint: { is_configured: boolean; last4: string | null };
  client_secret_hint: { is_configured: boolean; last4: string | null };
  redirect_uri: string | null;
}

interface SocialChannelItem {
  id: string;
  platform: SocialPlatform;
  account_name: string;
  account_handle: string | null;
  scopes: string[];
  status: "CONNECTED" | "EXPIRED" | "DISCONNECTED" | "MISSING_SCOPES";
  updated_at: string;
}

const PLATFORMS: SocialPlatform[] = [
  "youtube",
  "tiktok",
  "instagram",
  "facebook",
  "x",
];

export function ChannelsClient() {
  const [configs, setConfigs] = useState<Record<string, ProviderConfigItem>>({});
  const [channels, setChannels] = useState<SocialChannelItem[]>([]);
  const [editingPlatform, setEditingPlatform] = useState<SocialPlatform | null>(
    null
  );
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [disconnectId, setDisconnectId] = useState<string | null>(null);
  const [clearProvider, setClearProvider] = useState<SocialPlatform | null>(
    null
  );
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { pushToast } = useToast();

  const origin =
    typeof window !== "undefined" ? window.location.origin : undefined;

  const load = async () => {
    const [cfgRes, chRes] = await Promise.all([
      fetch("/api/provider-configs"),
      fetch("/api/channels"),
    ]);
    if (cfgRes.ok) {
      const d = (await cfgRes.json()) as { items: ProviderConfigItem[] };
      const map: Record<string, ProviderConfigItem> = {};
      for (const item of d.items) map[item.provider] = item;
      setConfigs(map);
    }
    if (chRes.ok) {
      const d = (await chRes.json()) as { items: SocialChannelItem[] };
      setChannels(d.items);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlatform) return;
    setBusy(true);
    try {
      const res = await fetch("/api/provider-configs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: editingPlatform,
          clientId: clientId.trim() || undefined,
          clientSecret: clientSecret.trim() || undefined,
          redirectUri: getOAuthCallbackUrl(editingPlatform, origin),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        pushToast("AUTH_ERR", data.error ?? "Failed to save OAuth keys");
        return;
      }
      pushToast(
        "SYS_OK",
        `${OAUTH_PROVIDERS[editingPlatform].label} credentials encrypted in PostgreSQL`
      );
      setEditingPlatform(null);
      setClientId("");
      setClientSecret("");
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    if (!disconnectId) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/channels?id=${encodeURIComponent(disconnectId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        pushToast("AUTH_ERR", "Failed to disconnect channel");
        return;
      }
      pushToast("SYS_OK", "Channel disconnected");
      setDisconnectId(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleClearSecrets = async () => {
    if (!clearProvider) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/provider-configs?provider=${encodeURIComponent(clearProvider)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        pushToast("AUTH_ERR", "Failed to clear provider secrets");
        return;
      }
      pushToast("SYS_OK", `Cleared ${clearProvider} app credentials`);
      setClearProvider(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const copyCallback = async (platform: SocialPlatform) => {
    const url = getOAuthCallbackUrl(platform, origin);
    await navigator.clipboard.writeText(url);
    setCopied(platform);
    pushToast("SYS_OK", `Copied ${platform} callback URL`);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {PLATFORMS.map((p) => {
          const spec = OAUTH_PROVIDERS[p];
          const cfg = configs[p];
          const callbackUrl = getOAuthCallbackUrl(p, origin);
          const connectedList = channels.filter((c) => c.platform === p);

          return (
            <div
              key={p}
              className="flex flex-col justify-between rounded-sm border border-grid bg-tactical p-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-primary">
                    {spec.label}
                  </h2>
                  <span
                    className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                      cfg?.is_configured
                        ? "border-nominal/50 bg-nominal/15 text-nominal"
                        : "border-grid bg-elevated text-muted"
                    }`}
                  >
                    {cfg?.is_configured ? "APP_CONFIGURED" : "NEEDS_KEYS"}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-muted">
                  {spec.notes}
                </p>

                <div className="flex items-center justify-between gap-2 rounded-sm border border-grid bg-obsidian px-2.5 py-1.5">
                  <span className="truncate font-mono text-[11px] text-primary">
                    {callbackUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyCallback(p)}
                    aria-label={`Copy ${spec.label} callback URL`}
                    className="shrink-0 text-muted hover:text-primary"
                  >
                    {copied === p ? (
                      <Check className="h-3.5 w-3.5 text-nominal" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {cfg?.is_configured ? (
                  <div className="font-mono text-[11px] text-muted">
                    ID: ••••{cfg.client_id_hint.last4 ?? "????"} | SECRET: ••••
                    {cfg.client_secret_hint.last4 ?? "????"}
                  </div>
                ) : null}

                {connectedList.length > 0 ? (
                  <div className="space-y-2 border-t border-grid pt-2">
                    {connectedList.map((ch) => (
                      <div
                        key={ch.id}
                        className="flex items-center justify-between gap-2 rounded-sm border border-nominal/40 bg-nominal/10 px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-primary">
                            {ch.account_name}
                          </div>
                          <div className="font-mono text-[10px] uppercase text-nominal">
                            {ch.status} ({ch.scopes.length} scopes)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDisconnectId(ch.id)}
                          aria-label={`Disconnect ${ch.account_name}`}
                          className="text-muted hover:text-primary"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-grid pt-3">
                <button
                  type="button"
                  onClick={() => setEditingPlatform(p)}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-grid bg-elevated px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-primary hover:border-wine"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Configure App
                </button>
                {cfg?.is_configured ? (
                  <>
                    <a
                      href={`/api/oauth/${p}/start`}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-wine bg-wine px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-primary shadow-wine hover:bg-wine-hover"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Connect Account
                    </a>
                    <button
                      type="button"
                      onClick={() => setClearProvider(p)}
                      className="ml-auto font-mono text-[10px] uppercase tracking-wider text-muted hover:text-primary"
                    >
                      Clear Keys
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <TacticalModal
        open={Boolean(editingPlatform)}
        onClose={() => setEditingPlatform(null)}
        title={
          editingPlatform
            ? `Configure ${OAUTH_PROVIDERS[editingPlatform].label} OAuth`
            : "Configure OAuth"
        }
        subtitle="Credentials are encrypted with AES-256-GCM before storage in PostgreSQL."
        badge="ZERO_TOUCH_OAUTH"
      >
        <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-4">
          <div className="space-y-1">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Client ID / App ID
            </label>
            <input
              type="text"
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="block font-mono text-xs uppercase tracking-wider text-muted">
              Client Secret / App Secret
            </label>
            <input
              type="password"
              required
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              className="w-full rounded-sm border border-grid bg-elevated px-3 py-2 font-mono text-xs text-primary focus:border-wine focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-grid pt-3">
            <button
              type="button"
              onClick={() => setEditingPlatform(null)}
              className="rounded-sm border border-grid bg-elevated px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-sm border border-wine bg-wine px-4 py-2 font-mono text-xs uppercase tracking-wider text-primary shadow-wine hover:bg-wine-hover disabled:opacity-40"
            >
              {busy ? "ENCRYPTING..." : "Save Encrypted Keys"}
            </button>
          </div>
        </form>
      </TacticalModal>

      <ConfirmDialog
        open={Boolean(disconnectId)}
        onClose={() => setDisconnectId(null)}
        onConfirm={handleDisconnect}
        title="Disconnect Social Channel"
        description="This removes the stored OAuth tokens for this social account from social_channels."
        confirmLabel="Disconnect"
        busy={busy}
      />

      <ConfirmDialog
        open={Boolean(clearProvider)}
        onClose={() => setClearProvider(null)}
        onConfirm={handleClearSecrets}
        title="Clear Provider App Secrets"
        description="This deletes the encrypted Client ID and Secret for this provider from provider_configs."
        confirmLabel="Clear Secrets"
        busy={busy}
      />
    </div>
  );
}
