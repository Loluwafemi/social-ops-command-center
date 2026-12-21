import React from "react";
import { AppShell } from "@/components/AppShell";
import { ModerationClient } from "@/components/ModerationClient";
import { requireAdminPage } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function ModerationPage() {
  const { email, securityState } = await requireAdminPage("/moderation");

  return (
    <AppShell
      title="Comment Moderation"
      userEmail={email}
      initialSecurityMode={securityState.mode}
      securityReason={securityState.reason}
      tourId="tour_moderation"
    >
      <ModerationClient />
    </AppShell>
  );
}
