# Testing Rules

- Test runner: Vitest (`npm test` from `command-center/`).
- A feature, API route, security invariant, or UI flow is not done until it
  has tests covering:
  - the happy path
  - at least one failure/edge case (bad input, unauthenticated, wrong role)
  - for security-sensitive code: the actual attack/bypass it defends against
    (e.g. SSRF to a metadata IP, tampered AES-GCM ciphertext, session replay
    after revocation epoch bump)
- Never mark a phase complete in `01_EXECUTION_PROMPT.md` if its tests are
  missing, skipped, or failing.
- Crypto (`lib/crypto.ts`): round-trip encrypt/decrypt test + tamper-rejection
  test (modified ciphertext/tag must throw, never silently decrypt garbage).
- SSRF (`lib/ssrf.ts`): table-driven test blocking RFC1918 ranges, loopback,
  link-local, and `169.254.169.254`, plus a positive case for a normal public
  HTTPS URL.
- Kill Switch (`lib/kill-switch.ts`): test all 3 state transitions
  (NOMINAL→CONTAINMENT→LOCKDOWN and back), and that mutation routes are
  blocked in CONTAINMENT/LOCKDOWN but reads still work in CONTAINMENT.
- Auth: test the `ALLOWED_ADMIN_EMAILS` allowlist (allowed/denied email) and
  that a bumped revocation epoch invalidates an existing session.
- API routes: integration test that GET responses never contain a decrypted
  secret field, only `is_configured` / `last4` / `scopes`.
- Close out every phase by stating the exact test command run and its result
  (pass/fail counts), not just "tests added."
