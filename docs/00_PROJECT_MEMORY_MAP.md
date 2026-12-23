# PROJECT MEMORY MAP: SOCIAL OPS COMMAND CENTER

> **System Directive:** Single source of truth for all architecture, schema, environment variables, styling tokens, security invariants, and service contracts. Never deviate from these identifiers across phases.

---

## 1. System Topology & Docker Networks

Two isolated Docker bridge networks:

- `ops_network` — application and reverse proxy traffic
- `socket_proxy_net` — internal-only network linking `command-center` to `docker-socket-proxy`

| Service Name | Network(s) | Subdomain | Internal Port | Role |
| :--- | :--- | :--- | :--- | :--- |
| `postgres` | `ops_network` | *(Internal Only)* | `5432` | Shared PostgreSQL 16 (`ops_db`, `n8n_db`, `postiz_db`) — encrypted secret & state store |
| `redis` | `ops_network` | *(Internal Only)* | `6379` | Ephemeral cache, queues, OAuth state/PKCE nonces, session revocation epoch |
| `n8n` | `ops_network` | `n8n.${DOMAIN}` | `5678` | Workflow automation engine (cron, moderation, metrics sync; kill-switch aware) |
| `postiz` | `ops_network` | `postiz.${DOMAIN}` | `4200` | Unified social media OAuth & video publishing API bridge |
| `command-center` | `ops_network`, `socket_proxy_net` | `ops.${DOMAIN}` | `3000` | Next.js 15 Cyberpunk Command Center, Self-Service Channels & Help UI |
| `docker-socket-proxy` | `socket_proxy_net` | *(Internal Only)* | `2375` | Restricted Docker API proxy (`CONTAINERS=1`, `POST=1`, `EXEC=0`, `VOLUMES=0`, `SWARM=0`) |
| `caddy` | `ops_network` | `*.${DOMAIN}` | `80`, `443` | Automatic HTTPS reverse proxy, security headers & rate limiting |

---

## 2. Canonical Bootstrap `.env` Contract

Only infrastructure and bootstrap secrets live in `.env`. Social provider credentials and channel tokens are managed via the UI and stored AES-256-GCM encrypted in PostgreSQL (`ops_db`).

```env
# --- CORE DOMAIN & NETWORK ---
DOMAIN=yourdomain.com
NODE_ENV=production

# --- POSTGRESQL (SHARED) ---
POSTGRES_HOST=postgres
POSTGRES_PORT=5432
POSTGRES_USER=ops_admin
POSTGRES_PASSWORD=changeme_strong_db_password
POSTGRES_OPS_DB=ops_db
POSTGRES_N8N_DB=n8n_db
POSTGRES_POSTIZ_DB=postiz_db
DATABASE_URL=postgresql://ops_admin:changeme_strong_db_password@postgres:5432/ops_db

# --- REDIS ---
REDIS_URL=redis://redis:6379

# --- AUTHENTICATION (AUTH.JS v5 + GOOGLE OAUTH) ---
AUTH_SECRET=changeme_32_char_random_secret
AUTH_URL=https://ops.yourdomain.com
GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_google_client_secret
ALLOWED_ADMIN_EMAILS=admin@yourdomain.com,operator@yourdomain.com

# --- ENCRYPTION MASTER KEY (FOR UI-SAVED DB SECRETS) ---
CONFIG_ENCRYPTION_KEY=changeme_64_char_hex_32_byte_key

# --- INTERNAL API BRIDGES ---
POSTIZ_API_URL=http://postiz:4200/api/public/v1
POSTIZ_API_KEY=your_generated_postiz_api_key
N8N_ENCRYPTION_KEY=changeme_32_char_n8n_encryption_key
N8N_WEBHOOK_URL=https://n8n.yourdomain.com
JWT_SECRET=changeme_32_char_postiz_jwt_secret

# --- SECURITY & KILL SWITCH ---
KILL_SWITCH_BREAKGLASS_TOKEN=changeme_48_char_breakglass_token
SECURITY_WEBHOOK_URL=optional_incident_webhook_url

# --- ALERTS (OPTIONAL BOOTSTRAP FALLBACK; EDITABLE IN UI) ---
TELEGRAM_BOT_TOKEN=optional_telegram_bot_token
TELEGRAM_CHAT_ID=optional_telegram_chat_id
```

## 3. Shared Database Schema (ops_db — 9 Tables)

1. **content_queue**: id (UUID PK), title (VARCHAR(255)), video_url (TEXT), caption (TEXT), platforms (TEXT[] — e.g. ARRAY['youtube','instagram','facebook','tiktok','x']), scheduled_at (TIMESTAMPTZ), status (DRAFT | SCHEDULED | PROCESSING | PUBLISHED | FAILED), external_post_ids (JSONB), error_log (TEXT), created_at (TIMESTAMPTZ)
2. **keyword_rules**: id (UUID PK), platform (youtube | instagram | facebook | tiktok | x | ALL), keyword (VARCHAR(120), lowercase), match_type (EXACT | WORD_BOUNDARY), reply_template (TEXT), is_active (BOOLEAN), trigger_count (INTEGER), created_at (TIMESTAMPTZ)
3. **processed_comments**: comment_id (VARCHAR(255) PK), platform (VARCHAR(32)), post_id (VARCHAR(255)), matched_rule_id (UUID FK -> keyword_rules(id) ON DELETE SET NULL), replied_at (TIMESTAMPTZ)
4. **post_metrics**: id (BIGSERIAL PK), post_id (VARCHAR(255)), platform (VARCHAR(32)), views (BIGINT), likes (BIGINT), comments_count (BIGINT), replies_sent (INTEGER), monetization_status (ELIGIBLE | LIMITED | INELIGIBLE | N_A), recorded_at (TIMESTAMPTZ)
5. **provider_configs**: id (UUID PK), provider (tiktok | youtube | instagram | facebook | x | telegram | postiz, UNIQUE), client_id_enc (TEXT), client_secret_enc (TEXT), extra_config_enc (TEXT), redirect_uri (TEXT), is_configured (BOOLEAN), updated_by (VARCHAR(255)), updated_at (TIMESTAMPTZ)
6. **social_channels**: id (UUID PK), platform (tiktok | youtube | instagram | facebook | x), account_name (VARCHAR(255)), account_handle (VARCHAR(255)), avatar_url (TEXT), postiz_integration_id (VARCHAR(255)), access_token_enc (TEXT), refresh_token_enc (TEXT), scopes (TEXT[]), status (CONNECTED | EXPIRED | DISCONNECTED | MISSING_SCOPES), expires_at (TIMESTAMPTZ), updated_at (TIMESTAMPTZ)
7. **user_preferences**: user_email (VARCHAR(255) PK), dismissed_guides (TEXT[] DEFAULT '{}'), completed_guides (TEXT[] DEFAULT '{}'), updated_at (TIMESTAMPTZ)
8. **security_state**: id (INTEGER PK, CHECK id = 1), mode (NOMINAL | CONTAINMENT | LOCKDOWN), reason (TEXT), triggered_by (VARCHAR(255)), sessions_revoked_at (TIMESTAMPTZ), updated_at (TIMESTAMPTZ)
9. **security_audit_log**: id (BIGSERIAL PK), event_type (KILL_SWITCH_ARMED | CONTAINMENT_ENABLED | LOCKDOWN_ENABLED | DISARM_ATTEMPT | SESSIONS_REVOKED | AUTH_DENIED | SSRF_BLOCKED), actor (VARCHAR(255)), source_ip (INET), metadata (JSONB), created_at (TIMESTAMPTZ)

## 4. Auth, Hardening & Kill Switch Invariants

- **Admin Auth:** Auth.js v5 (next-auth@beta) with Google provider only. Normalize user.email.toLowerCase() against ALLOWED_ADMIN_EMAILS.split(','). Reject unauthorized accounts with an ACCESS_DENIED cyberpunk lock screen and log AUTH_DENIED to security_audit_log.
- **Zero Secret Leakage:** GET routes never return plaintext decrypted secrets — only is_configured, masked hints (last4), and scopes.
- **Container Hardening:** cap_drop: [ALL], security_opt: [no-new-privileges:true], read_only: true + tmpfs where supported, non-root users, internal-only DB/Redis/socket-proxy networks, pids_limit, and memory caps.
- **SSRF Protection:** Block RFC1918, loopback, link-local, and cloud metadata IPs (169.254.169.254) on video_url fetches; enforce HTTPS and payload size limits.
- **3-Tier Kill Switch:**
    - NOMINAL: Normal operations.
    - CONTAINMENT: Halts outgoing automation (n8n paused/stopped via docker-socket-proxy), blocks queue/moderation/OAuth mutations, keeps read-only telemetry open for admins.
    - LOCKDOWN: Stops n8n and postiz via docker-socket-proxy, revokes all active sessions via epoch bump in Redis + security_state.sessions_revoked_at, blocks all routes except /login, /api/auth/*, and break-glass /api/security/kill-switch, writes to security_audit_log, fires Telegram/webhook alerts.
- **No Auto-Disarm:** Returning to NOMINAL requires explicit admin auth, reason note, and audit log entry. Out-of-band CLI script scripts/kill-switch.sh uses KILL_SWITCH_BREAKGLASS_TOKEN
