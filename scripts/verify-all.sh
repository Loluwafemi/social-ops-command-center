#!/usr/bin/env bash
# ==============================================================================
# Social Ops Command Center — Full End-to-End Verification (Phases 1–5)
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo ">>> [1/4] Running Phase 1 infrastructure, SQL, Caddy & CLI checks..."
"${ROOT_DIR}/scripts/verify-phase1.sh"

echo ""
echo ">>> [2/4] Running Command Center unit, guard, API, workflow & security regression tests..."
(cd "${ROOT_DIR}/command-center" && npm test)

echo ""
echo ">>> [3/4] Running TypeScript typecheck..."
(cd "${ROOT_DIR}/command-center" && npm run typecheck)

echo ""
echo ">>> [4/4] Running Next.js production standalone build..."
(cd "${ROOT_DIR}/command-center" && npm run build)

echo ""
echo "ALL PHASES (1–5) VERIFIED SUCCESSFULLY."
