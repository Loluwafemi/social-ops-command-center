import React from "react";
import { AppShell } from "@/components/AppShell";
import { ChannelsClient } from "@/components/ChannelsClient";
import { requireAdminPage } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function ChannelsPage() {
  const { email, securityState } = await requireAdminPage("/channels");

  return (
    <AppShell
      title="Social Channels"
      userEmail={email}
      initialSecurityMode={securityState.mode}
      securityReason={securityState.reason}
      tourId="tour_channels"
    >
      <ChannelsClient />
    </AppShell>
  );
}
