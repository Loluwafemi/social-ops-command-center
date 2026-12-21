import React from "react";
import { ShieldAlert, Lock } from "lucide-react";
import { signIn } from "@/auth";

interface LoginPageProps {
  searchParams: Promise<{ error?: string; lockdown?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const isAccessDenied = params.error === "AccessDenied";
  const isLockdown = params.lockdown === "1";

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-sm border border-grid bg-tactical shadow-wine">
        <div className="h-1 w-full bg-wine shadow-wine" />
        <div className="space-y-5 p-6">
          <div className="space-y-1.5">
            <div className="font-mono text-[11px] uppercase tracking-widest text-muted">
              SOCIAL OPS COMMAND CENTER
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-primary">
              {isAccessDenied ? "ACCESS_DENIED" : "Operator Authentication"}
            </h1>
            <p className="text-sm text-muted">
              {isAccessDenied
                ? "Your Google account is not on the ALLOWED_ADMIN_EMAILS allowlist. This attempt has been logged."
                : "Sign in with an authorized Google Workspace or admin account to access the Command Center."}
            </p>
          </div>

          {isLockdown ? (
            <div className="flex items-start gap-2.5 rounded-sm border border-wine bg-wine/20 p-3">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <div className="text-xs leading-relaxed text-primary">
                <span className="font-mono uppercase tracking-wider">
                  LOCKDOWN ACTIVE:
                </span>{" "}
                All sessions were revoked and automation containers stopped.
                Disarm via break-glass CLI or authorized admin session.
              </div>
            </div>
          ) : null}

          {isAccessDenied ? (
            <div className="flex items-start gap-2.5 rounded-sm border border-wine bg-wine/25 p-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="font-mono text-xs uppercase tracking-wider text-primary">
                SECURITY_AUDIT_LOG: AUTH_DENIED RECORDED
              </div>
            </div>
          ) : null}

          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/" });
            }}
          >
            <button
              type="submit"
              className="w-full rounded-sm border border-wine bg-wine px-4 py-2.5 font-mono text-xs uppercase tracking-wider text-primary shadow-wine transition-colors hover:bg-wine-hover"
            >
              Sign in with Google OAuth
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
