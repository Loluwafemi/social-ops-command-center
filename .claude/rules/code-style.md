# Code Style Rules

- TypeScript strict mode; no `any` unless justified in a comment.
- Reuse before creating: check `lib/`, `components/` for an existing crypto
  wrapper, SSRF validator, auth guard, or modal/toast primitive before writing
  a new one. Duplicating any of these is a defect, not a style nit.
- No placeholder comments (`// TODO`, `// FIXME: later`) in code presented as
  "done." Either implement it or don't include the file yet.
- Never invent env var names, table/column names, status enum values, or
  Docker network names — they must match `docs/00_PROJECT_MEMORY_MAP.md`
  exactly. If something's missing there, flag it instead of guessing.
- API routes: GET handlers never return decrypted secrets — only
  `is_configured`, masked `last4`, and `scopes`.
- UI: cyberpunk tokens only (`docs/02_DESIGN_SYSTEM.md`) — no light mode, no
  pastel gradients, no bubbly rounded cards. Sharp/clipped corners only.
- Destructive or high-risk actions (delete rule, purge queue, disconnect
  channel, clear secret, revoke session, toggle Kill Switch) must go through
  `<ConfirmDialog />` — no silent destructive mutations.
- Every page: plain-English subtitle (from `04_HELP_CONTENT_SEED.md`) +
  `<GuideTour />` + global `[ ? HELP ]` search.
