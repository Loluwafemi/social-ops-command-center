# Operations, Hardening & Zero-Touch Runbook

## 1. Zero-Touch Deployment Checklist
1. Copy `.env.example` to `.env` and populate all `changeme_*` secrets:
   - Generate `AUTH_SECRET`, `N8N_ENCRYPTION_KEY`, `JWT_SECRET` (`openssl rand -hex 16`).
   - Generate `CONFIG_ENCRYPTION_KEY` (`openssl rand -hex 32` — **exact 64 hex chars**).
   - Generate `KILL_SWITCH_BREAKGLASS_TOKEN` (`openssl rand -hex 24` — **48 hex chars**).
   - Set `DOMAIN`, `AUTH_URL`, `N8N_WEBHOOK_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `ALLOWED_ADMIN_EMAILS`.
2. Start the stack:
   ```bash
   docker compose up -d --build
   ```
3. Import the 4 workflows from `n8n/workflows/*.json` into `https://n8n.${DOMAIN}` and bind your PostgreSQL credential.
4. Open `https://ops.${DOMAIN}`, sign in with an allowlisted Google account, and configure all social platforms (`/channels`) plus Postiz/Telegram keys (`/settings`) directly in the UI—**zero code edits or container restarts required**.

---

## 2. VPS Firewall & Host Hardening (Ubuntu / Debian)
```bash
# 1. UFW: deny all incoming by default, allow only SSH, HTTP, HTTPS
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw enable

# 2. SSH: disable password auth and root login (/etc/ssh/sshd_config)
# PasswordAuthentication no
# PermitRootLogin no
sudo systemctl reload ssh

# 3. fail2ban: protect SSH against brute force
sudo apt-get update && sudo apt-get install -y fail2ban
sudo systemctl enable --now fail2ban
```

---

## 3. Backup & Restore Runbook

> **CRITICAL RECOVERY WARNING (`CONFIG_ENCRYPTION_KEY`):**
> All OAuth App IDs, App Secrets, and `social_channels` access/refresh tokens in `ops_db` are encrypted with AES-256-GCM using `CONFIG_ENCRYPTION_KEY`.
> **If you lose `CONFIG_ENCRYPTION_KEY`, database backups of `provider_configs` and `social_channels` cannot be decrypted.** Store `.env` (and specifically `CONFIG_ENCRYPTION_KEY`) in an offline password manager / encrypted vault separately from your DB backups.

### Backup PostgreSQL (`ops_db`, `n8n_db`, `postiz_db`)
```bash
docker exec ops_postgres pg_dumpall -U "${POSTGRES_USER:-ops_admin}" | gzip > "backup_pg_$(date +%Y%m%d_%H%M%S).sql.gz"
```

### Restore PostgreSQL
```bash
gunzip -c backup_pg_YYYYMMDD_HHMMSS.sql.gz | docker exec -i ops_postgres psql -U "${POSTGRES_USER:-ops_admin}" -d postgres
```

---

## 4. 3-Tier Kill Switch Incident Drill

### Fire Containment (Pause Outgoing Automation)
- **UI:** Click `[ KILL SWITCH ]` -> select `CONTAINMENT` -> enter reason -> type `CONTAINMENT`.
- **CLI (Out-of-Band):**
  ```bash
  ./scripts/kill-switch.sh containment --reason "Incident drill: anomaly check"
  ```
- **Verify:** `ops_n8n` stops, mutations (`POST`/`PUT`/`PATCH`/`DELETE`) return `423 Locked`, read-only telemetry (`/`, `/api/security/audit-log`) remains accessible.

### Fire Lockdown (Full Isolation & Session Revocation)
- **UI / CLI:**
  ```bash
  ./scripts/kill-switch.sh lockdown --reason "Incident drill: suspected token leak"
  ```
- **Verify:** `ops_n8n` and `ops_postiz` stop, Redis `ops:security:sessions_revoked_at` epoch bumps, active admin sessions are invalidated, `LOCKDOWN_ENABLED` and `SESSIONS_REVOKED` are logged in `security_audit_log`.

### Recover to `NOMINAL` (No Auto-Disarm)
```bash
./scripts/kill-switch.sh disarm --reason "Drill complete: all checks nominal"
```
- **Verify:** `ops_n8n` and `ops_postiz` restart, `DISARM_ATTEMPT` is logged in `security_audit_log`, and `security_state.mode` returns to `NOMINAL`.
