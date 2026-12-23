# /deploy

Walk through deploying or redeploying the stack. Do not skip steps even if
they seem obvious — this runbook exists so nothing is done from memory.

## Steps
1. Confirm which environment: fresh VPS bootstrap vs. redeploy of an existing
   stack. If existing, warn that `CONFIG_ENCRYPTION_KEY` must not change
   (it decrypts everything already stored in `ops_db`) — see
   `docs/00_PROJECT_MEMORY_MAP.md` §2 and §4.
2. Verify `.env` is populated from `.env.example` with real values for every
   key in `docs/00_PROJECT_MEMORY_MAP.md` §2 — do not invent new keys, do not
   leave `changeme_*` placeholders.
3. `docker compose config` — validate the compose file parses before bringing
   anything up.
4. `docker compose up -d postgres redis` — bring up state stores first; wait
   for healthy status.
5. Run Postgres init SQL (creates `ops_db`, `n8n_db`, `postiz_db`, all 9
   `ops_db` tables, and the singleton `security_state` row in `NOMINAL`) if
   this is a fresh database.
6. `docker compose up -d n8n postiz command-center caddy`.
7. Confirm Caddy obtained TLS and security headers are present
   (`curl -I https://ops.$DOMAIN`).
8. Sign in once as an `ALLOWED_ADMIN_EMAILS` account; confirm the dashboard
   loads and `security_state.mode` shows `NOMINAL`.
9. Smoke-test one OAuth connect flow end-to-end (per
   `docs/03_API_AND_OAUTH_CONTRACTS.md`) before telling the operator the
   deploy is done.
10. Confirm `scripts/kill-switch.sh` is reachable out-of-band with
    `KILL_SWITCH_BREAKGLASS_TOKEN` as a break-glass fallback.

## Never
- Never restart containers or edit `.env` as the *normal* path for adding a
  social account — that's a zero-touch UI operation via `/channels`.
- Never rotate `CONFIG_ENCRYPTION_KEY` without a documented re-encryption
  migration; doing so silently orphans every stored secret.
