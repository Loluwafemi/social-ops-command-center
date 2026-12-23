# Skill: review

Use this skill when asked to review a diff, PR, or set of changed files
against this project's invariants before merge.

## When to trigger
- "review this PR / diff / branch"
- Before marking a phase complete in `01_EXECUTION_PROMPT.md`
- Any request to check code against project rules

## What to check, in order
1. **Source-of-truth drift** — any new/renamed env var, table, column, status
   enum, or Docker network not present in `docs/00_PROJECT_MEMORY_MAP.md`?
   Flag it; do not silently accept it.
2. **Secret leakage** — any GET/response/log path that could expose a
   decrypted secret, token, or key instead of `is_configured`/`last4`/`scopes`?
3. **SSRF** — any new outbound fetch of a user-supplied URL (especially
   `video_url`) that skips the shared SSRF validator in `lib/ssrf.ts`?
4. **Kill Switch compliance** — does every new mutating route/workflow check
   `security_state.mode` before acting? Does it correctly stay read-only-safe
   in `CONTAINMENT` and fully blocked in `LOCKDOWN`?
5. **Auth** — does every protected route go through the shared auth guard
   (allowlist + revocation epoch), not a one-off check?
6. **Duplication** — does this change reintroduce a crypto wrapper, SSRF
   check, auth guard, or modal/toast primitive that already exists in `lib/`
   or `components/`?
7. **UI consistency** — cyberpunk tokens from `02_DESIGN_SYSTEM.md`; subtitle +
   `<GuideTour />` + help search present on any new page; `<ConfirmDialog />`
   on any new destructive action.
8. **Tests** — per `.claude/rules/testing.md`: happy path + failure/edge case
   present for every new route/invariant/flow. Run `npm test`, `npm run
   typecheck`, `npm run lint` from `command-center/` and report pass/fail.

## Output format
- A short pass/fail line per check above.
- Any violation quoted with file + line.
- A final verdict: `APPROVE`, `APPROVE WITH NITS`, or `BLOCK — see above`.
