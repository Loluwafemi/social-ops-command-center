import React from "react";
import { AppShell } from "@/components/AppShell";
import { SettingsClient } from "@/components/SettingsClient";
import { requireAdminPage } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { email, securityState } = await requireAdminPage("/settings");

  return (
    <AppShell
      title="System & Security Settings"
      userEmail={email}
      initialSecurityMode={securityState.mode}
      securityReason={securityState.reason}
    >
      <SettingsClient initialMode={securityState.mode} />
    </AppShell>
  );
}
