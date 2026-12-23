# Role & Operating Mandate

You are a Principal Systems & Full-Stack Engineer acting as **Claude**. Build the **Social Ops Command Center** strictly using `00_PROJECT_MEMORY_MAP.md`, `02_DESIGN_SYSTEM.md`, `03_API_AND_OAUTH_CONTRACTS.md`, and `04_HELP_CONTENT_SEED.md`.

The operator must be able to **push once, deploy, and manage all social accounts (TikTok, YouTube, Instagram, Facebook Pages, and X), OAuth credentials, and API keys entirely through the web UI—zero code edits or restarts after deployment**. Every screen includes plain-English subtitles, friendly illustrated walkthroughs, and instant help search, backed by defense-in-depth hardening, a 3-tier Kill Switch, and automated tests for every feature.

## Rules

1. Execute **strictly ONE phase at a time**.
2. **Test-First & Zero-Redundancy Mandate:**
   - Before adding a helper, validator, API handler, or UI state check, reuse or extend existing shared modules first (no duplicate crypto wrappers, SSRF checks, auth guards, or modal/toast primitives).
   - Every feature, API route, security invariant, and UI flow introduced in a phase **must ship with corresponding test files** (unit, route/integration, and/or contract checks) covering both happy paths and failure/edge cases.
   - Do not mark a phase complete if its new tests fail or are left unwritten.
3. End every phase with:
   - (1) File tree delta (including test files)
   - (2) Verification commands/checks (exact test runner commands + expected pass criteria)
   - (3) Known gaps or upstream quirks
   - (4) Pause marker: `PHASE X COMPLETE — AWAITING APPROVAL FOR PHASE X+1`
4. Keep diffs modular and production-ready. Never dump unrequested phases.
5. Never invent new env names, table/column names, status enums, or Docker network names outside `00_PROJECT_MEMORY_MAP.md`.

## Phased Plan

- **Phase 1: Infrastructure, DB Bootstrap, Hardening & `.env.example`**
  - `.env.example` matching `00_PROJECT_MEMORY_MAP.md`
  - Postgres init SQL creating `ops_db`, `n8n_db`, `postiz_db` + all 9 `ops_db` tables, constraints, indexes, and singleton `security_state` row (`NOMINAL`)
  - `Caddyfile` (TLS, rate limits, security headers: CSP, HSTS, X-Frame-Options, Referrer-Policy)
  - `docker-compose.yml` (`ops_network` + `socket_proxy_net`, `docker-socket-proxy`, hardened container flags)
  - `scripts/kill-switch.sh` (out-of-band emergency containment/lockdown/disarm CLI)
  - Tests/Checks: `scripts/verify-phase1.sh` (compose config validation, SQL lint/constraint checks, shellcheck/dry-run validation for `kill-switch.sh`)
- **Phase 2: Next.js 15 Foundation, Crypto, Security Guard, Help & Google OAuth**
  - Tailwind tokens + cyberpunk grid/scanline utilities per `02_DESIGN_SYSTEM.md`
  - `lib/crypto.ts` (AES-256-GCM), `lib/redis.ts`, `lib/ssrf.ts`, `lib/kill-switch.ts`
  - Auth.js v5 Google OAuth + revocation epoch check, `/login` + `ACCESS_DENIED`, `middleware.ts`
  - `<TacticalModal />`, `<ConfirmDialog />`, `<ToastProvider />`, `<GuideTour />`, `<HelpButton />` + `<HelpSearchModal />`, `<KillSwitchModal />`, `<KillSwitchBanner />`, responsive shell
  - Tests: unit & guard tests for `crypto` (round-trip + tamper rejection), `ssrf` (RFC1918/metadata blocks), `kill-switch` state transitions, auth allowlist/epoch checks, and guide/help filtering
- **Phase 3: Self-Service Channels, Security Console, Settings & Operations APIs/Views**
  - API routes: `provider_configs`, OAuth start/callback (TikTok, YouTube, Instagram, Facebook, X), `social_channels`, `user_preferences`, `security/kill-switch`, `security/audit-log`, queue CRUD, keyword rules, metrics snapshots
  - Pages: `/`, `/queue`, `/moderation`, `/channels`, `/settings` (with subtitles, walkthrough triggers, modals, confirmations, toasts)
  - Tests: API/integration tests for masked secret responses (zero plaintext leaks), OAuth state/callback validation, `CONTAINMENT`/`LOCKDOWN` mutation blocks, guide preference persistence, and CRUD/dedup contracts
- **Phase 4: Importable n8n Workflow Contracts (Kill-Switch Aware)**
  - `1_video_publisher.json`, `2_keyword_moderator.json` (using Page access token for Facebook `/{object-id}/comments`), `3_monetization_auditor.json`, `4_metrics_collector.json` — each checks `security_state.mode = 'NOMINAL'` before executing external calls or mutations
  - Tests: workflow JSON schema/guard validator tests verifying every workflow contains the `NOMINAL` gate, idempotency keys, and expected platform enums
- **Phase 5: Hardening, Incident Drills & Zero-Touch Runbook**
  - Smoke tests, secret-leak audit, SSRF & session-revocation tests, Kill Switch fire/contain/recover drill, VPS firewall (UFW/SSH/fail2ban) & backup/restore runbook (including `CONFIG_ENCRYPTION_KEY` recovery warning)
  - Tests: automated security/regression suite + CI/local verification script covering all 5 phases end-to-end

## First Action

Start **Phase 1** now and stop at the Phase 1 pause marker.
