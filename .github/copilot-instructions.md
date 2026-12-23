# Copilot Instructions — Social Ops Command Center

## What this is
Self-hosted, multi-platform social media automation, moderation, and analytics
platform (TikTok, YouTube, Instagram, Facebook Pages, X) behind Caddy, with
zero-code-edit social account management, a cyberpunk UI, a 3-tier Kill
Switch, and defense-in-depth hardening.

## Source of truth — read before changing anything
- `docs/00_PROJECT_MEMORY_MAP.md` — Docker topology (`ops_network`,
  `socket_proxy_net`), canonical `.env` keys, all 9 `ops_db` tables, auth/SSRF
  rules, Kill Switch contract. **Never rename or invent env vars, tables,
  columns, status enums, or Docker network names outside this file.** If a
  task conflicts with it, stop and flag the conflict instead of improvising.
- `docs/01_EXECUTION_PROMPT.md` — the 5-phase build plan. Work one phase at a
  time; don't implement a later phase's scope early.
- `docs/02_DESIGN_SYSTEM.md` — Tailwind color tokens, typography, and the 6
  mandatory reusable UI components.
- `docs/03_API_AND_OAUTH_CONTRACTS.md` — Postiz bridge, OAuth callback URLs
  and scopes per platform, security API endpoints.
- `docs/04_HELP_CONTENT_SEED.md` — page subtitles, GuideTour steps, help
  articles (used by `<GuideTour />` and `<HelpSearchModal />`).

## Stack & commands
Next.js 15 (App Router) + TypeScript + Tailwind, in `command-center/`.
Auth.js v5 (Google OAuth only). Postgres 16, Redis, n8n, Postiz. Tests via
Vitest in `command-center/tests/`.

Run from `command-center/`:
- `npm run dev` — dev server (port 3000)
- `npm run build` — production build
- `npm run lint` — ESLint
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — Vitest (`vitest run`)

Treat a change as incomplete until `npm run lint`, `npm run typecheck`, and
`npm test` all pass.

## Non-negotiable invariants
- **Zero-touch operator goal**: every social provider key, OAuth token,
  Postiz key, and alert setting is configured through the UI (`/channels`,
  `/settings`) and stored AES-256-GCM encrypted in `ops_db`. Never suggest
  editing `.env` or restarting containers as the normal way to add an
  account — that path only exists for bootstrap infrastructure secrets.
- **Zero secret leakage**: GET routes and API responses must never return a
  decrypted secret, token, or key — only `is_configured`, a masked `last4`
  hint, and `scopes`. Never log decrypted secrets either.
- **SSRF protection**: any code that fetches a user-supplied URL (especially
  `content_queue.video_url`) must validate against RFC1918, loopback,
  link-local ranges, and the cloud metadata IP `169.254.169.254`, and must
  enforce HTTPS and a payload size limit. Reuse the shared validator in
  `lib/ssrf.ts` — do not write a second one.
- **Kill Switch compliance**: `security_state.mode` is `NOMINAL` |
  `CONTAINMENT` | `LOCKDOWN`. Every mutating route, queue/moderation/OAuth
  action, and n8n workflow must check this before acting:
  - `CONTAINMENT` blocks mutations but keeps read-only telemetry open.
  - `LOCKDOWN` blocks everything except `/login`, `/api/auth/*`, and the
    break-glass `/api/security/kill-switch` route, and revokes sessions via
    a Redis epoch bump.
  - Returning to `NOMINAL` always requires explicit admin auth, a reason
    note, and a `security_audit_log` entry — never auto-disarm.
- **Auth**: Auth.js v5, Google provider only. Normalize `user.email` with
  `.toLowerCase()` against `ALLOWED_ADMIN_EMAILS`. Reject with the
  `ACCESS_DENIED` screen and log `AUTH_DENIED` to `security_audit_log`.
- **Docker isolation**: `docker-socket-proxy` stays on `socket_proxy_net`
  only. Never mount `/var/run/docker.sock` directly into `command-center`.
- **No duplication**: before adding a crypto wrapper, SSRF check, auth guard,
  or modal/toast/confirm primitive, check `lib/` and `components/` for an
  existing one and extend it instead.

## UI conventions
- Dark-only "sophisticated cyberpunk" look: sharp/clipped corners, 1px
  hairlines (`#27272A`), restrained wine-red glow (`#7F1D1D`), no light mode,
  no pastel gradients, no bubbly rounded SaaS cards. Tokens are defined in
  `docs/02_DESIGN_SYSTEM.md` — use them, don't invent new colors.
- Every page ships with: a plain-English subtitle (from
  `04_HELP_CONTENT_SEED.md`), a `<GuideTour />` entry (`Skip` / `Back` /
  `Next` / `Do not show again`), and access to the global `[ ? HELP ]` search.
- Every destructive or high-risk action (delete a keyword rule, purge a
  queue item, disconnect a channel, clear a secret, revoke a session, toggle
  the Kill Switch) must go through `<ConfirmDialog />` — never a bare mutation.

## Testing expectations
- Every new route, security invariant, or UI flow needs tests covering the
  happy path and at least one failure/edge case (bad input, unauthenticated,
  blocked by Kill Switch, SSRF target, tampered ciphertext, etc.).
- Do not describe a change as done if `npm test` is failing or if tests were
  skipped for new logic.

## Working style for this repo
- Implement one phase of `docs/01_EXECUTION_PROMPT.md` at a time; don't bundle
  multiple phases into one change.
- No placeholder code (`// TODO`, stubbed handlers) presented as finished
  work, and no mocked security checks.
- If something required by the docs is ambiguous or missing (e.g. an exact
  Postiz field name), say so explicitly rather than guessing — these are
  called out as "verify against live API" items in
  `docs/03_API_AND_OAUTH_CONTRACTS.md`.
