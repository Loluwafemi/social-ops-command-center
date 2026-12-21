import React from "react";
import { AppShell } from "@/components/AppShell";
import { QueueClient } from "@/components/QueueClient";
import { requireAdminPage } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const { email, securityState } = await requireAdminPage("/queue");

  return (
    <AppShell
      title="Content Queue"
      userEmail={email}
      initialSecurityMode={securityState.mode}
      securityReason={securityState.reason}
    >
      <QueueClient />
    </AppShell>
  );
}
