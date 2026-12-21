#!/usr/bin/env bash
# ==============================================================================
# Social Ops Command Center — Out-of-Band Break-Glass Kill Switch CLI
# ==============================================================================
# Usage:
#   ./scripts/kill-switch.sh status [--url <base_url>] [--dry-run]
#   ./scripts/kill-switch.sh containment --reason "<reason>" [--url <base_url>] [--dry-run]
#   ./scripts/kill-switch.sh lockdown --reason "<reason>" [--url <base_url>] [--dry-run]
#   ./scripts/kill-switch.sh disarm --reason "<reason>" [--url <base_url>] [--dry-run]
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

_ORIG_TOKEN="${KILL_SWITCH_BREAKGLASS_TOKEN:-}"
_ORIG_DOMAIN="${DOMAIN:-}"
_ORIG_OPS_BASE_URL="${OPS_BASE_URL:-}"

if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck source=/dev/null
  source "${ROOT_DIR}/.env"
  set +a
fi

[[ -n "${_ORIG_TOKEN}" ]] && KILL_SWITCH_BREAKGLASS_TOKEN="${_ORIG_TOKEN}"
[[ -n "${_ORIG_DOMAIN}" ]] && DOMAIN="${_ORIG_DOMAIN}"
[[ -n "${_ORIG_OPS_BASE_URL}" ]] && OPS_BASE_URL="${_ORIG_OPS_BASE_URL}"

usage() {
  cat <<'EOF'
Usage:
  kill-switch.sh <command> [options]

Commands:
  status         Query current security_state mode
  containment    Set mode to CONTAINMENT (halts n8n & outgoing mutations)
  lockdown       Set mode to LOCKDOWN (stops n8n & postiz, revokes all sessions)
  disarm         Return mode to NOMINAL (requires explicit --reason)

Options:
  --reason <text>   Required reason note for containment, lockdown, or disarm
  --url <base_url>  Override target base URL (default: https://ops.${DOMAIN})
  --dry-run         Validate arguments and print redacted request without sending
  -h, --help        Show this help message
EOF
}

if [[ $# -lt 1 ]]; then
  usage
  exit 1
fi

COMMAND="$1"
shift

if [[ "${COMMAND}" == "-h" || "${COMMAND}" == "--help" ]]; then
  usage
  exit 0
fi

REASON=""
BASE_URL="${OPS_BASE_URL:-}"
DRY_RUN=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --reason)
      if [[ $# -lt 2 ]]; then
        echo "ERROR: --reason requires a value" >&2
        exit 1
      fi
      REASON="$2"
      shift 2
      ;;
    --url)
      if [[ $# -lt 2 ]]; then
        echo "ERROR: --url requires a value" >&2
        exit 1
      fi
      BASE_URL="$2"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "ERROR: Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ -z "${BASE_URL}" ]]; then
  if [[ -n "${DOMAIN:-}" ]]; then
    BASE_URL="https://ops.${DOMAIN}"
  else
    echo "ERROR: DOMAIN or OPS_BASE_URL / --url must be set" >&2
    exit 1
  fi
fi

BASE_URL="${BASE_URL%/}"
ENDPOINT="${BASE_URL}/api/security/kill-switch"

TOKEN="${KILL_SWITCH_BREAKGLASS_TOKEN:-}"
if [[ -z "${TOKEN}" ]]; then
  echo "ERROR: KILL_SWITCH_BREAKGLASS_TOKEN is not set" >&2
  exit 1
fi

case "${COMMAND}" in
  status)
    METHOD="GET"
    PAYLOAD=""
    ;;
  containment)
    METHOD="POST"
    TARGET_MODE="CONTAINMENT"
    ;;
  lockdown)
    METHOD="POST"
    TARGET_MODE="LOCKDOWN"
    ;;
  disarm|nominal)
    METHOD="POST"
    TARGET_MODE="NOMINAL"
    ;;
  *)
    echo "ERROR: Unknown command '${COMMAND}'" >&2
    usage >&2
    exit 1
    ;;
esac

if [[ "${METHOD}" == "POST" ]]; then
  if [[ -z "${REASON// /}" ]]; then
    echo "ERROR: --reason is required for '${COMMAND}'" >&2
    exit 1
  fi
  if ! command -v jq >/dev/null 2>&1; then
    echo "ERROR: jq is required to construct JSON payloads safely" >&2
    exit 1
  fi
  PAYLOAD="$(jq -nc \
    --arg mode "${TARGET_MODE}" \
    --arg reason "${REASON}" \
    --arg confirmPhrase "${TARGET_MODE}" \
    '{mode: $mode, reason: $reason, confirmPhrase: $confirmPhrase}')"
fi

if [[ "${DRY_RUN}" == "true" ]]; then
  echo "[DRY-RUN] ${METHOD} ${ENDPOINT}"
  echo "[DRY-RUN] Authorization: Bearer ***REDACTED***"
  if [[ -n "${PAYLOAD}" ]]; then
    echo "[DRY-RUN] Body: ${PAYLOAD}"
  fi
  exit 0
fi

if ! command -v curl >/dev/null 2>&1; then
  echo "ERROR: curl is required" >&2
  exit 1
fi

TMP_BODY="$(mktemp)"
trap 'rm -f "${TMP_BODY}"' EXIT

if [[ "${METHOD}" == "GET" ]]; then
  HTTP_CODE="$(curl -sS -o "${TMP_BODY}" -w "%{http_code}" \
    -X GET "${ENDPOINT}" \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "Accept: application/json")"
else
  HTTP_CODE="$(curl -sS -o "${TMP_BODY}" -w "%{http_code}" \
    -X POST "${ENDPOINT}" \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "Content-Type: application/json" \
    -H "Accept: application/json" \
    -d "${PAYLOAD}")"
fi

cat "${TMP_BODY}"
echo ""

if [[ "${HTTP_CODE}" -lt 200 || "${HTTP_CODE}" -ge 300 ]]; then
  echo "ERROR: Kill switch request failed with HTTP ${HTTP_CODE}" >&2
  exit 1
fi
