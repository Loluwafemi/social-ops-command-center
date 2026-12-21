# <img src="assets/social-ops-logo.svg" alt="Social Ops logo" width="40" /> Social Ops Command Center

Social Ops Command Center is a Docker-based control plane for scheduling social
video releases, moderating comments, collecting post metrics, monitoring
monetization status, and applying an operational kill switch.

The stack combines:

- **Command Center**: Next.js 15 application and authenticated API
- **PostgreSQL 16**: application, n8n, and Postiz databases
- **Redis 7**: Postiz state and session-revocation state
- **n8n**: scheduled publishing, moderation, monetization, and metrics jobs
- **Postiz**: social publishing bridge
- **Caddy**: automatic HTTPS and reverse proxy
- **Docker socket proxy**: narrowly scoped Docker control for the kill switch

## Public Services

| Service | Hostname |
| --- | --- |
| Command Center | `https://ops.<DOMAIN>` |
| n8n | `https://n8n.<DOMAIN>` |
| Postiz | `https://postiz.<DOMAIN>` |

Ports `80`, `443/tcp`, and `443/udp` must be reachable from the internet for
Caddy TLS. The host firewall should expose only the SSH, HTTP, and HTTPS ports
required by the deployment.

## Repository Layout

```text
command-center/       Next.js application, UI, APIs, and Vitest suite
n8n/workflows/        Four importable n8n workflow JSON files
postgres/init/        Shared database bootstrap SQL
scripts/              Deployment verification and break-glass kill-switch CLI
docs/                 Operations and hardening runbook
Caddyfile             Public HTTPS routes and security headers
docker-compose.yml    Complete hardened service topology
.env.example          Canonical environment template
```

## Prerequisites

Production deployment requires:

- Linux host with Docker Engine and Docker Compose
- Public DNS records for `ops.<DOMAIN>`, `n8n.<DOMAIN>`, and
  `postiz.<DOMAIN>`
- Ports `80` and `443` available
- Google OAuth application credentials
- Accounts/API access for the social platforms you intend to use
- Optional: Telegram bot token and chat ID

For local application development, install Node.js 22 and npm 10+. A running
PostgreSQL and Redis instance is still required unless one is supplied through
environment variables.

## Initial Setup

1. Copy the environment template:

   ```bash
   cp .env.example .env
   ```

2. Replace every `changeme_*` value. Generate secrets from a terminal:

   ```bash
   openssl rand -hex 16  # AUTH_SECRET, N8N_ENCRYPTION_KEY, JWT_SECRET
   openssl rand -hex 32  # CONFIG_ENCRYPTION_KEY: exactly 64 hex characters
   openssl rand -hex 24  # KILL_SWITCH_BREAKGLASS_TOKEN: exactly 48 hex characters
   ```

   `CONFIG_ENCRYPTION_KEY` protects provider and channel secrets in PostgreSQL.
   Back it up separately from database dumps. Losing this key makes existing
   encrypted values unreadable.

3. Set the domain and public URLs:

   ```dotenv
   DOMAIN=example.com
   AUTH_URL=https://ops.example.com
   N8N_WEBHOOK_URL=https://n8n.example.com
   ```

4. Configure Google OAuth and register these callback URLs for the provider:

   - Authorized redirect URI: `https://ops.example.com/api/auth/callback/google`
   - Add the Google account emails to `ALLOWED_ADMIN_EMAILS`

5. Validate and start the stack:

   ```bash
   docker compose config --quiet
   docker compose up -d --build
   ```

6. Verify the containers and services:

   ```bash
   docker compose ps
   ./scripts/verify-all.sh
   ```

The bootstrap SQL creates `ops_db`, `n8n_db`, and `postiz_db`, the nine tables
used by the Command Center, required constraints, indexes, and an initial
`security_state` row in `NOMINAL` mode.

## Importing n8n Workflows

Open `https://n8n.<DOMAIN>`, create or select the PostgreSQL credential used by
the n8n PostgreSQL nodes, and import:

- `n8n/workflows/1_video_publisher.json`
- `n8n/workflows/2_keyword_moderator.json`
- `n8n/workflows/3_monetization_auditor.json`
- `n8n/workflows/4_metrics_collector.json`

Bind the PostgreSQL credential to every workflow and activate the workflows only
after Postiz, social channels, and provider credentials have been configured.
The workflows run in UTC on the following schedules:

| Workflow | Schedule | Function |
| --- | --- | --- |
| Video publisher | Every 10 minutes | Claims due jobs, uploads media to Postiz, creates posts, and records success/failure |
| Keyword moderator | Every 5 minutes | Evaluates active keyword rules and deduplicates comment replies |
| Monetization auditor | Every 30 minutes | Checks YouTube monetization state and sends Telegram alerts |
| Metrics collector | Every 60 minutes | Reads connected-channel analytics and inserts metric snapshots |

Every workflow checks `security_state` and stops before mutations unless the
mode is `NOMINAL`.

## Using the Command Center

Sign in at `https://ops.<DOMAIN>` with an email in `ALLOWED_ADMIN_EMAILS`.
The main pages are:

- `/` — operational KPI totals and recent metrics
- `/queue` — create, schedule, inspect, and delete publishing jobs
- `/moderation` — create, enable, disable, and delete keyword reply rules
- `/channels` — configure OAuth applications and connect/disconnect channels
- `/settings` — service health, Postiz/Telegram settings, onboarding reset,
  security audit log, and kill switch controls

### Publishing Queue

The queue accepts a public HTTPS video URL, title, caption, target platforms,
and optional schedule. Queue statuses are:

`DRAFT`, `SCHEDULED`, `PROCESSING`, `PUBLISHED`, or `FAILED`.

The video URL is validated against SSRF rules before storage. Private,
loopback, link-local, metadata, and otherwise non-public destinations are
blocked.

### Moderation Rules

Moderation rules have a platform, keyword, match type, and reply template.

- `EXACT` matches the normalized comment text exactly.
- `WORD_BOUNDARY` matches the keyword as a whole word.
- `ALL` can apply a rule to every supported social platform.

The moderator workflow records processed comments for idempotency.

### Social Providers

YouTube, TikTok, Instagram, Facebook, and X support OAuth configuration from
`/channels`. OAuth callback URLs are generated for the current Command Center
origin. Provider-specific requirements are documented in the channel UI.

Provider client credentials, extra configuration, Postiz keys, Telegram
configuration, and channel access/refresh tokens are encrypted with
AES-256-GCM and stored in PostgreSQL. API responses expose only masked hints.

### Postiz and Telegram Settings

Use `/settings` to store the Postiz API key and Telegram bot token/chat ID.
These values are written as encrypted provider configuration. They can also be
supplied through the `.env` bootstrap values.

At present, the checked-in n8n workflows read `POSTIZ_API_URL`,
`POSTIZ_API_KEY`, `TELEGRAM_BOT_TOKEN`, and `TELEGRAM_CHAT_ID` from the n8n
process environment, while `/settings` stores provider values in `ops_db`.
If the values differ, add them to the n8n service's environment or configure
equivalent values in n8n, and restart/recreate n8n before activating those
workflows. The Docker Compose file should be extended to forward these variables
for a single bootstrap configuration:

```yaml
n8n:
  environment:
    POSTIZ_API_URL: ${POSTIZ_API_URL:-http://postiz:4200/api/public/v1}
    POSTIZ_API_KEY: ${POSTIZ_API_KEY:-}
    TELEGRAM_BOT_TOKEN: ${TELEGRAM_BOT_TOKEN:-}
    TELEGRAM_CHAT_ID: ${TELEGRAM_CHAT_ID:-}
```

## Configuration

### Required Infrastructure Variables

| Variable | Purpose |
| --- | --- |
| `DOMAIN` | Base domain; creates `ops`, `n8n`, and `postiz` subdomains |
| `POSTGRES_*` | Shared PostgreSQL bootstrap credentials and database names |
| `DATABASE_URL` | Command Center connection to `ops_db` |
| `REDIS_URL` | Redis connection used for OAuth state and session revocation |

### Authentication and Encryption

| Variable | Purpose |
| --- | --- |
| `AUTH_SECRET` | Auth.js signing/encryption secret |
| `AUTH_URL` | Canonical public Command Center URL |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `ALLOWED_ADMIN_EMAILS` | Comma-separated allowlist of admin emails |
| `CONFIG_ENCRYPTION_KEY` | 64-character hexadecimal AES-256-GCM master key |

### Integration and Incident Variables

| Variable | Purpose |
| --- | --- |
| `POSTIZ_API_URL` | Postiz public API base URL |
| `POSTIZ_API_KEY` | Postiz API key used by workflows |
| `N8N_ENCRYPTION_KEY` | n8n credential encryption key |
| `N8N_WEBHOOK_URL` | Public n8n base URL |
| `JWT_SECRET` | Postiz application signing secret |
| `KILL_SWITCH_BREAKGLASS_TOKEN` | Bearer token for the out-of-band CLI |
| `SECURITY_WEBHOOK_URL` | Optional HTTPS incident webhook |
| `TELEGRAM_BOT_TOKEN` | Optional Telegram alert bot |
| `TELEGRAM_CHAT_ID` | Optional Telegram target chat |

Do not commit `.env`. It is excluded by `.gitignore`.

## Kill Switch

The kill switch has three modes:

| Mode | Outbound mutations | n8n | Postiz | Sessions |
| --- | --- | --- | --- | --- |
| `NOMINAL` | Allowed | Running | Running | Normal |
| `CONTAINMENT` | Blocked | Stopped | Running | Normal |
| `LOCKDOWN` | Blocked | Stopped | Stopped | Revoked |

Every transition requires a reason of at least three characters and an exact
confirmation phrase: `CONTAINMENT`, `LOCKDOWN`, or `NOMINAL`.

From the UI:

1. Open `/settings`.
2. Select the kill switch control.
3. Choose a mode and enter the reason and confirmation phrase.

From the break-glass CLI:

```bash
./scripts/kill-switch.sh status
./scripts/kill-switch.sh containment --reason "Incident investigation"
./scripts/kill-switch.sh lockdown --reason "Possible credential compromise"
./scripts/kill-switch.sh disarm --reason "Recovery checks passed"
```

The CLI reads `.env`, but shell variables can override values from that file.
Use `--dry-run` to inspect the method and payload without sending it.
Set `OPS_BASE_URL` or pass `--url` to target a non-default Command Center URL.

Lockdown and session revocation are intentionally not undone automatically.
An explicit `disarm` operation is required after recovery.

## Testing

Install dependencies once:

```bash
cd command-center
npm ci
```

Run the test suites and static checks:

```bash
npm test
npm run typecheck
npm run build
npm run lint
```

The top-level verification script runs infrastructure contracts, unit/security
regression tests, type checking, and a production build:

```bash
./scripts/verify-all.sh
```

Vitest coverage includes:

- API operations and authorization behavior
- API security and secret handling
- Auth allowlisting and session revocation
- AES-256-GCM encryption
- Kill-switch transitions
- SSRF URL validation
- n8n workflow contracts and kill-switch gates
- Help content and security regressions

Phase 1 verification also validates `.env.example`, Docker Compose, PostgreSQL
bootstrap SQL, Caddy routes, and the kill-switch CLI. It creates a temporary
`.env` when one is absent and removes it on exit.

## Local Development

Start the Command Center directly with PostgreSQL and Redis configured:

```bash
cd command-center
npm ci
npm run dev
```

The application defaults to port `3000`. Set at least `DATABASE_URL`,
`REDIS_URL`, `AUTH_SECRET`, Google OAuth variables, `ALLOWED_ADMIN_EMAILS`, and
`CONFIG_ENCRYPTION_KEY` for meaningful local operation.

The full Docker stack is the preferred environment because it supplies database
initialization, networking, Caddy, n8n, Postiz, and the socket proxy:

```bash
docker compose up -d --build
docker compose logs -f command-center
```

## API Surface

All application APIs except Auth.js and the break-glass kill-switch route require
an allowlisted authenticated session unless explicitly noted.

| Route | Methods | Purpose |
| --- | --- | --- |
| `/api/auth/*` | Auth.js | Google sign-in/sign-out/session handlers |
| `/api/queue` | GET, POST, PATCH, DELETE | Publishing queue |
| `/api/moderation` | GET, POST, PATCH, DELETE | Keyword moderation rules |
| `/api/channels` | GET, DELETE | Connected social channel inventory |
| `/api/provider-configs` | GET, PUT, DELETE | Encrypted provider credentials |
| `/api/oauth/<platform>/start` | GET | Begin provider OAuth flow |
| `/api/oauth/<platform>/callback` | GET | Complete provider OAuth flow |
| `/api/metrics` | GET | Post telemetry and KPI totals |
| `/api/health/services` | GET | PostgreSQL, Redis, n8n, and Postiz health |
| `/api/user-preferences` | GET, PUT | Guide/onboarding preferences |
| `/api/security/audit-log` | GET | Recent security events |
| `/api/security/kill-switch` | GET, POST | Read/transition security mode |

Mutating endpoints are blocked in `CONTAINMENT` and `LOCKDOWN`. Read-only
telemetry routes remain available in containment. In lockdown, the middleware
allows only login, Auth.js, kill-switch, static assets, and health surfaces.

## Backup and Restore

Back up PostgreSQL and the Docker volumes, and keep `.env` in a separate secure
vault. At minimum, back up `ops_db`, `n8n_db`, `postiz_db`, and
`CONFIG_ENCRYPTION_KEY`.

```bash
docker exec ops_postgres pg_dumpall -U "${POSTGRES_USER:-ops_admin}" \
  | gzip > "backup_pg_$(date +%Y%m%d_%H%M%S).sql.gz"
```

Restore:

```bash
gunzip -c backup_pg_YYYYMMDD_HHMMSS.sql.gz \
  | docker exec -i ops_postgres psql -U "${POSTGRES_USER:-ops_admin}" -d postgres
```

The full operations procedure, including host hardening and incident drills, is
in [`docs/OPERATIONS_AND_HARDENING_RUNBOOK.md`](docs/OPERATIONS_AND_HARDENING_RUNBOOK.md).

## Security and Operational Notes

- Keep the Docker socket isolated behind `docker-socket-proxy`; never mount
  `/var/run/docker.sock` directly into Command Center.
- Restrict `ALLOWED_ADMIN_EMAILS` to intended operators. Authentication denies
  unlisted emails and records `AUTH_DENIED`.
- Keep `.env`, OAuth secrets, database backups, and `CONFIG_ENCRYPTION_KEY`
  out of source control and separate from ordinary application backups.
- The workflow imports are inactive by default; activate only after credential
  binding and end-to-end checks.
- n8n PostgreSQL nodes require a PostgreSQL credential named and configured
  explicitly in n8n; the JSON workflow files do not contain database secrets.
- Postiz and n8n credentials are sensitive infrastructure configuration.
  Rotate `JWT_SECRET`, `N8N_ENCRYPTION_KEY`, API keys, and OAuth secrets through
  a controlled maintenance window.
- Caddy and the application provide security headers and TLS; keep Caddy, Docker
  images, npm dependencies, and host OS packages patched.
- Lockdown stops only `ops_n8n` and `ops_postiz` through Docker control. It does
  not stop PostgreSQL, Redis, Caddy, or Command Center.
- Before production use, confirm provider-specific scopes, app review status,
  token refresh behavior, and the real workflow payloads against the APIs of
  YouTube, Meta, TikTok, X, Postiz, and n8n.

<p align="center">
  <img src="assets/social-ops-logo.svg" alt="Social Ops Command Center logo" width="180" />
</p>