import { describe, expect, it } from "vitest";
import {
  isMutationBlocked,
  isRouteBlockedInLockdown,
  validateKillSwitchTransition,
} from "@/lib/kill-switch";

describe("Kill Switch state & route guards", () => {
  it("blocks mutations in CONTAINMENT and LOCKDOWN, allows in NOMINAL", () => {
    expect(isMutationBlocked("NOMINAL")).toBe(false);
    expect(isMutationBlocked("CONTAINMENT")).toBe(true);
    expect(isMutationBlocked("LOCKDOWN")).toBe(true);
  });

  it("gates all routes in LOCKDOWN except /login, /api/auth/*, and /api/security/kill-switch", () => {
    expect(isRouteBlockedInLockdown("/login")).toBe(false);
    expect(isRouteBlockedInLockdown("/api/auth/signin")).toBe(false);
    expect(isRouteBlockedInLockdown("/api/security/kill-switch")).toBe(false);
    expect(isRouteBlockedInLockdown("/")).toBe(true);
    expect(isRouteBlockedInLockdown("/queue")).toBe(true);
    expect(isRouteBlockedInLockdown("/api/queue")).toBe(true);
  });

  it("validates transition confirmPhrase and reason", () => {
    expect(
      validateKillSwitchTransition({
        targetMode: "CONTAINMENT",
        reason: "Rate spike detected",
        confirmPhrase: "CONTAINMENT",
      })
    ).toEqual({
      ok: true,
      mode: "CONTAINMENT",
      reason: "Rate spike detected",
    });

    expect(
      validateKillSwitchTransition({
        targetMode: "LOCKDOWN",
        reason: "Suspected token leak",
        confirmPhrase: "wrong",
      }).ok
    ).toBe(false);

    expect(
      validateKillSwitchTransition({
        targetMode: "NOMINAL",
        reason: " ",
        confirmPhrase: "NOMINAL",
      }).ok
    ).toBe(false);
  });
});
