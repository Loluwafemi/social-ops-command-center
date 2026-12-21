import React from "react";
import { AppShell } from "@/components/AppShell";
import { OverviewClient } from "@/components/OverviewClient";
import { requireAdminPage } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { email, securityState } = await requireAdminPage("/");

  return (
    <AppShell
      title="Command Overview"
      userEmail={email}
      initialSecurityMode={securityState.mode}
      securityReason={securityState.reason}
      tourId="tour_dashboard"
    >
      <OverviewClient />
    </AppShell>
  );
}
