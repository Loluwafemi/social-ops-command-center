# CLAUDE.md — Social Ops Command Center

## What this is
Self-hosted, multi-platform social media automation, moderation, and analytics
platform (TikTok, YouTube, Instagram, Facebook Pages, X) behind Caddy, with
zero-code-edit account management, a cyberpunk UI, a 3-tier Kill Switch, and
defense-in-depth hardening.

## Source of truth (read these before changing anything)
- `docs/00_PROJECT_MEMORY_MAP.md` — topology, `.env` keys, all 9 `ops_db` tables,
  auth/SSRF rules, Kill Switch contract. **Never rename env vars, tables,
  columns, enums, or Docker networks defined here.**
- `docs/01_EXECUTION_PROMPT.md` — 5-phase build plan and per-phase deliverables.
- `docs/02_DESIGN_SYSTEM.md` — Tailwind tokens, typography, mandatory UI primitives.
- `docs/03_API_AND_OAUTH_CONTRACTS.md` — Postiz bridge, OAuth callback URLs, scopes.
- `docs/04_HELP_CONTENT_SEED.md` — page subtitles, GuideTour steps, help articles.

If a request conflicts with `00_PROJECT_MEMORY_MAP.md`, stop and flag it instead
of silently renaming anything.

## Stack
- Next.js 15 (App Router) + TypeScript, `command-center/`
- Tailwind CSS (cyberpunk tokens in `02_DESIGN_SYSTEM.md`)
- Auth.js v5 (Google OAuth only) + `ALLOWED_ADMIN_EMAILS` allowlist
- Postgres 16 (`ops_db`, `n8n_db`, `postiz_db`), Redis, n8n, Postiz
- Vitest for tests (`command-center/tests/`)

## Commands
Run from `command-center/`:
- `npm run dev` — local dev server (port 3000)
- `npm run build` — production build
- `npm run lint` — ESLint (Next.js config)
- `npm run typecheck` — `tsc --noEmit`
- `npm test` — Vitest (`vitest run`)

A phase is not complete until lint, typecheck, and test all pass.

## Non-negotiables
- **Zero-touch operator goal**: every social provider key, OAuth token, Postiz
  key, and alert setting is configured via `/channels` or `/settings` in the
  UI, AES-256-GCM encrypted into `ops_db`. Never tell the operator to edit
  `.env` or restart containers to add an account.
- **No secret leakage**: GET routes return only `is_configured`, masked
  `last4` hints, and scopes — never decrypted secrets, in responses or logs.
- **SSRF**: validate every `video_url` against RFC1918/loopback/link-local/
  `169.254.169.254` before fetching.
- **Kill Switch**: respect `security_state.mode` (`NOMINAL` / `CONTAINMENT` /
  `LOCKDOWN`) in middleware, mutating routes, and n8n workflows. No auto-disarm.
- **Docker isolation**: `docker-socket-proxy` stays on `socket_proxy_net` only;
  never mount `/var/run/docker.sock` into `command-center`.
- **Anti-redundancy**: reuse existing `lib/`, `components/` helpers (crypto,
  SSRF, auth guards, modals/toasts) instead of duplicating them.

## Working style
- One phase from `01_EXECUTION_PROMPT.md` per change set. Don't jump ahead.
- No `// TODO` placeholders, no truncated files, no mocked security checks.
- Every new route/feature/invariant ships with tests (happy path + failure/edge
  case) in the same change.
- See `.claude/rules/` and `.claude/commands/` for more detail.
