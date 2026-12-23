#!/usr/bin/env bash
# ==============================================================================
# Social Ops Command Center — Phase 1 Verification & Contract Test Suite
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${ROOT_DIR}"

PASS_COUNT=0
FAIL_COUNT=0
CREATED_TEMP_ENV=false

cleanup() {
  if [[ "${CREATED_TEMP_ENV}" == "true" && -f "${ROOT_DIR}/.env" ]]; then
    rm -f "${ROOT_DIR}/.env"
  fi
}
trap cleanup EXIT

pass() {
  echo "  [PASS] $1"
  PASS_COUNT=$((PASS_COUNT + 1))
}

fail() {
  echo "  [FAIL] $1" >&2
  FAIL_COUNT=$((FAIL_COUNT + 1))
}

echo "=== 1. Checking .env.example canonical keys ==="
REQUIRED_ENV_KEYS=(
  DOMAIN NODE_ENV
  POSTGRES_HOST POSTGRES_PORT POSTGRES_USER POSTGRES_PASSWORD
  POSTGRES_OPS_DB POSTGRES_N8N_DB POSTGRES_POSTIZ_DB DATABASE_URL
  REDIS_URL
  AUTH_SECRET AUTH_URL GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET ALLOWED_ADMIN_EMAILS
  CONFIG_ENCRYPTION_KEY
  POSTIZ_API_URL POSTIZ_API_KEY N8N_ENCRYPTION_KEY N8N_WEBHOOK_URL JWT_SECRET
  KILL_SWITCH_BREAKGLASS_TOKEN SECURITY_WEBHOOK_URL
  TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID
)

if [[ -f "${ROOT_DIR}/.env.example" ]]; then
  for key in "${REQUIRED_ENV_KEYS[@]}"; do
    if grep -qE "^${key}=" "${ROOT_DIR}/.env.example"; then
      :
    else
      fail ".env.example missing canonical key: ${key}"
    fi
  done
  pass ".env.example contains all ${#REQUIRED_ENV_KEYS[@]} canonical keys"
else
  fail ".env.example not found"
fi

echo "=== 2. Validating docker-compose.yml ==="
if [[ ! -f "${ROOT_DIR}/.env" ]]; then
  cp "${ROOT_DIR}/.env.example" "${ROOT_DIR}/.env"
  CREATED_TEMP_ENV=true
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE_COMMAND=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE_COMMAND=(docker-compose)
else
  fail "Docker Compose is not installed"
  COMPOSE_COMMAND=()
fi

if [[ ${#COMPOSE_COMMAND[@]} -gt 0 ]] && "${COMPOSE_COMMAND[@]}" --env-file "${ROOT_DIR}/.env" config --quiet; then
  pass "docker compose config is valid"
else
  if [[ ${#COMPOSE_COMMAND[@]} -gt 0 ]]; then fail "docker compose config validation failed"; fi
fi

COMPOSE_RENDERED=""
if [[ ${#COMPOSE_COMMAND[@]} -gt 0 ]]; then
  COMPOSE_RENDERED="$("${COMPOSE_COMMAND[@]}" --env-file "${ROOT_DIR}/.env" config)"
else
  COMPOSE_RENDERED="$(cat "${ROOT_DIR}/docker-compose.yml")"
fi

python3 - <<'PY' "${COMPOSE_RENDERED}"
import sys

cfg = sys.argv[1]
required_snippets = [
    "ops_network:",
    "socket_proxy_net:",
    "internal: true",
    "docker-socket-proxy:",
    "CONTAINERS:",
    "POST:",
    "EXEC:",
    "VOLUMES:",
    "SWARM:",
    "no-new-privileges:true",
    "cap_drop:",
    "pids_limit:",
]
missing = [s for s in required_snippets if s not in cfg]
if missing:
    print(f"Missing required compose hardening/network snippets: {missing}", file=sys.stderr)
    sys.exit(1)

# Ensure command-center does not mount docker.sock directly
cc_section = cfg.split("command-center:")[1].split("\n  ")[0]
if "/var/run/docker.sock" in cc_section:
    print("command-center must NOT mount /var/run/docker.sock directly", file=sys.stderr)
    sys.exit(1)
PY
pass "docker-compose.yml topology, socket-proxy isolation, and hardening flags verified"
if [[ "${CREATED_TEMP_ENV}" == "true" && -f "${ROOT_DIR}/.env" ]]; then
  rm -f "${ROOT_DIR}/.env"
  CREATED_TEMP_ENV=false
fi

echo "=== 3. Validating postgres/init/01_init.sql ==="
SQL_FILE="${ROOT_DIR}/postgres/init/01_init.sql"
if [[ -f "${SQL_FILE}" ]]; then
  python3 - <<'PY' "${SQL_FILE}"
import re, sys

sql = open(sys.argv[1], "r", encoding="utf-8").read()

for db in ["ops_db", "n8n_db", "postiz_db"]:
    if f"CREATE DATABASE {db}" not in sql:
        raise SystemExit(f"Missing database creation for {db}")

tables = [
    "content_queue",
    "keyword_rules",
    "processed_comments",
    "post_metrics",
    "provider_configs",
    "social_channels",
    "user_preferences",
    "security_state",
    "security_audit_log",
]
for t in tables:
    if not re.search(rf"CREATE TABLE IF NOT EXISTS {t}\b", sql):
        raise SystemExit(f"Missing table definition: {t}")

required_constraints = [
    "CHECK (id = 1)",
    "VALUES (1, 'NOMINAL'",
    "ON DELETE SET NULL",
    "CHECK (keyword = LOWER(keyword))",
    "'KILL_SWITCH_ARMED'",
    "'CONTAINMENT_ENABLED'",
    "'LOCKDOWN_ENABLED'",
    "'SSRF_BLOCKED'",
]
for c in required_constraints:
    if c not in sql:
        raise SystemExit(f"Missing constraint/seed: {c}")

# Check balanced parentheses outside single-quoted strings
in_sq = False
depth = 0
i = 0
while i < len(sql):
    ch = sql[i]
    if ch == "'" and (i + 1 >= len(sql) or sql[i + 1] != "'"):
        in_sq = not in_sq
    elif not in_sq:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth < 0:
                raise SystemExit("Unbalanced closing parenthesis in SQL")
    i += 1
if depth != 0:
    raise SystemExit(f"Unbalanced parentheses in SQL (depth={depth})")
PY
  pass "01_init.sql defines all 3 DBs, 9 tables, constraints, and balanced syntax"
else
  fail "postgres/init/01_init.sql not found"
fi

echo "=== 4. Validating Caddyfile ==="
CADDYFILE="${ROOT_DIR}/Caddyfile"
if [[ -f "${CADDYFILE}" ]]; then
  for token in 'ops.{$DOMAIN}' 'n8n.{$DOMAIN}' 'postiz.{$DOMAIN}' 'Strict-Transport-Security' 'X-Frame-Options' 'Referrer-Policy' 'Content-Security-Policy' 'reverse_proxy command-center:3000'; do
    if ! grep -qF "${token}" "${CADDYFILE}"; then
      fail "Caddyfile missing required directive/header: ${token}"
    fi
  done
  for token in 'rate_limit' 'zone auth_strict' '/api/auth/*' '/api/oauth/*' 'events 20' 'zone ops_general' 'events 120'; do
    if ! grep -qF "${token}" "${CADDYFILE}"; then
      fail "Caddyfile missing rate-limit directive: ${token}"
    fi
  done
  COMPOSE_RENDERED=""
  if [[ ${#COMPOSE_COMMAND[@]} -gt 0 ]]; then
    COMPOSE_RENDERED="$("${COMPOSE_COMMAND[@]}" --env-file "${ROOT_DIR}/.env" config)"
  else
    COMPOSE_RENDERED="$(cat "${ROOT_DIR}/docker-compose.yml")"
  fi
  if echo "${COMPOSE_RENDERED}" | grep -A12 -E '^  caddy:' | grep -qE '^[[:space:]]+image:'; then
    fail "caddy service still resolves to a bare image tag"
  fi
  if ! echo "${COMPOSE_RENDERED}" | grep -A12 -E '^  caddy:' | grep -q 'context:.*caddy'; then
    fail "caddy service does not resolve to the ./caddy build context"
  fi
  pass "Caddyfile rate-limit directives and custom build context verified"
  pass "Caddyfile routes and security headers verified"
else
  fail "Caddyfile not found"
fi

echo "=== 5. Validating scripts/kill-switch.sh ==="
KS_SCRIPT="${ROOT_DIR}/scripts/kill-switch.sh"
if [[ -x "${KS_SCRIPT}" ]]; then
  pass "scripts/kill-switch.sh is executable"
else
  fail "scripts/kill-switch.sh is not executable"
fi

if bash -n "${KS_SCRIPT}"; then
  pass "scripts/kill-switch.sh bash syntax check passed"
else
  fail "scripts/kill-switch.sh bash syntax check failed"
fi

if command -v shellcheck >/dev/null 2>&1; then
  if shellcheck "${KS_SCRIPT}"; then
    pass "shellcheck passed on scripts/kill-switch.sh"
  else
    fail "shellcheck failed on scripts/kill-switch.sh"
  fi
else
  echo "  [INFO] shellcheck not installed; skipped optional lint"
fi

# Dry-run positive tests
DRY_STATUS="$(KILL_SWITCH_BREAKGLASS_TOKEN=test_token_12345 DOMAIN=example.com "${KS_SCRIPT}" status --dry-run)"
if echo "${DRY_STATUS}" | grep -q "GET https://ops.example.com/api/security/kill-switch" && ! echo "${DRY_STATUS}" | grep -q "test_token_12345"; then
  pass "kill-switch.sh status --dry-run succeeded and redacted token"
else
  fail "kill-switch.sh status --dry-run failed or leaked token"
fi

DRY_LOCKDOWN="$(KILL_SWITCH_BREAKGLASS_TOKEN=test_token_12345 DOMAIN=example.com "${KS_SCRIPT}" lockdown --reason "drill test" --dry-run)"
if echo "${DRY_LOCKDOWN}" | grep -q '"mode":"LOCKDOWN"' && echo "${DRY_LOCKDOWN}" | grep -q '"confirmPhrase":"LOCKDOWN"'; then
  pass "kill-switch.sh lockdown --dry-run produced valid JSON payload"
else
  fail "kill-switch.sh lockdown --dry-run payload invalid"
fi

DRY_DISARM="$(KILL_SWITCH_BREAKGLASS_TOKEN=test_token_12345 DOMAIN=example.com "${KS_SCRIPT}" disarm --reason "resolved" --dry-run)"
if echo "${DRY_DISARM}" | grep -q '"mode":"NOMINAL"' && echo "${DRY_DISARM}" | grep -q '"confirmPhrase":"NOMINAL"'; then
  pass "kill-switch.sh disarm --dry-run produced valid JSON payload"
else
  fail "kill-switch.sh disarm --dry-run payload invalid"
fi

# Negative tests (missing --reason, missing token)
if KILL_SWITCH_BREAKGLASS_TOKEN=test_token_12345 DOMAIN=example.com "${KS_SCRIPT}" containment --dry-run >/dev/null 2>&1; then
  fail "kill-switch.sh containment without --reason should fail"
else
  pass "kill-switch.sh containment rejects missing --reason"
fi

if (unset KILL_SWITCH_BREAKGLASS_TOKEN; DOMAIN=example.com "${KS_SCRIPT}" status --dry-run >/dev/null 2>&1); then
  fail "kill-switch.sh without KILL_SWITCH_BREAKGLASS_TOKEN should fail"
else
  pass "kill-switch.sh rejects missing KILL_SWITCH_BREAKGLASS_TOKEN"
fi

echo ""
echo "Phase 1 Verification Summary: ${PASS_COUNT} passed, ${FAIL_COUNT} failed."
if [[ "${FAIL_COUNT}" -gt 0 ]]; then
  exit 1
fi
