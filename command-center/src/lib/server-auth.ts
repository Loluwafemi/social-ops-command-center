import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isAllowedAdminEmail } from "@/lib/auth-guards";
import { getSecurityState, isRouteBlockedInLockdown } from "@/lib/kill-switch";

export async function requireAdminPage(pathname: string) {
  const securityState = await getSecurityState().catch(() => ({
    id: 1,
    mode: "NOMINAL" as const,
    reason: null,
    triggered_by: null,
    sessions_revoked_at: null,
    updated_at: new Date().toISOString(),
  }));

  if (
    securityState.mode === "LOCKDOWN" &&
    isRouteBlockedInLockdown(pathname)
  ) {
    redirect("/login?lockdown=1");
  }

  const session = await auth();
  const email = session?.user?.email;
  if (!email || !isAllowedAdminEmail(email)) {
    redirect("/login");
  }

  return {
    email,
    name: session.user?.name ?? email,
    securityState,
  };
}
