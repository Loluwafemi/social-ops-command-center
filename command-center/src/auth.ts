import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { isAllowedAdminEmail, isSessionRevoked } from "@/lib/auth-guards";
import { logSecurityAuditEvent } from "@/lib/kill-switch";
import { getSessionRevokedAtMs } from "@/lib/redis";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user }) {
      const email = user?.email ?? null;
      if (!isAllowedAdminEmail(email)) {
        await logSecurityAuditEvent({
          eventType: "AUTH_DENIED",
          actor: email ?? "unknown",
          metadata: { reason: "Email not in ALLOWED_ADMIN_EMAILS" },
        }).catch(() => undefined);
        return false;
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user?.email) {
        token.email = user.email.toLowerCase();
        token.issuedAtMs = Date.now();
      }
      return token;
    },
    async session({ session, token }) {
      const revokedAtMs = await getSessionRevokedAtMs();
      const issuedAtMs =
        typeof token.issuedAtMs === "number" ? token.issuedAtMs : undefined;
      if (isSessionRevoked(issuedAtMs, revokedAtMs)) {
        return {
          ...session,
          user: undefined,
          expires: new Date(0).toISOString(),
        };
      }
      if (session.user && typeof token.email === "string") {
        session.user.email = token.email;
      }
      return session;
    },
  },
});
