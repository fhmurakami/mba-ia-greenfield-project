#!/usr/bin/env bash
# scripts/sync-openapi.sh — repo-root OpenAPI sync script (runs on HOST, not inside a container)
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="${REPO_ROOT}/nestjs-project/openapi.json"
DEST="${REPO_ROOT}/next-frontend/openapi.json"

if [[ ! -f "${SRC}" ]]; then
  echo "error: upstream OpenAPI spec not found at ${SRC}" >&2
  echo "hint: generate the upstream OpenAPI spec first." >&2
  exit 1
fi

cp "${SRC}" "${DEST}"
echo "synced: nestjs-project/openapi.json → next-frontend/openapi.json"
