#!/usr/bin/env bash
#
# apps/api/scripts/migrate-deploy.sh — the ONLY sanctioned way to apply
# Prisma migrations to a production database (Hito 15,
# docs/hitos/15d_security_deploy_artifacts.md).
#
# THIS SCRIPT IS A REFERENCE ARTIFACT: it has been reviewed and its
# `--help`/dry-run behavior exercised locally against the dev
# `core-reservas-db` container, but it has NEVER been run with
# NODE_ENV=production against a real production database, because no real
# production database exists yet (see docs/hitos/14a_deployment_topology_cto.md).
#
# It deliberately runs `prisma migrate deploy`, never `prisma migrate dev`:
#   - `migrate deploy` only APPLIES already-committed migration files from
#     prisma/migrations/ in order. It never generates a new migration,
#     never prompts interactively, and never resets or drops data — the
#     right command for CI/CD and production, per Prisma's own docs.
#   - `migrate dev` is a DEVELOPMENT command: it can generate new
#     migrations from schema drift and, when it detects drift or a
#     conflicting history, can prompt to reset the database. Root
#     CLAUDE.md section 4, gate 4.1 already requires explicit founder
#     approval before running ANY migration; this script exists so that,
#     once approved, the actual command run is always the safe one, never
#     the dev one, regardless of who runs it or from where.
#
# Usage (from the repo root, or anywhere — path-independent):
#   DATABASE_URL="postgresql://user:pass@host:5432/dbname" \
#     ./apps/api/scripts/migrate-deploy.sh
#
# With a connection pooler in front of Postgres (Supabase), DATABASE_URL is
# the pooled runtime URL and DIRECT_URL must be set to the unpooled one
# (schema.prisma `directUrl`); `migrate deploy` uses DIRECT_URL. Without a
# pooler, DIRECT_URL may be omitted and defaults to DATABASE_URL.
#
# Intended callers: a deploy pipeline's release step, or a human operator
# running it by hand on the target host AFTER the founder has explicitly
# approved that specific migration run (root CLAUDE.md gate 4.1). This
# script does not itself ask for approval — the approval gate is a human
# process step, not something a shell script can enforce.

set -euo pipefail

# --- Safety checks -----------------------------------------------------

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "[migrate-deploy] ERROR: DATABASE_URL is not set. Refusing to run." >&2
  echo "[migrate-deploy] This script never assumes a default connection string." >&2
  exit 1
fi

# Never print DATABASE_URL itself (root CLAUDE.md section 4: never log
# credentials). Print only enough to sanity-check which host/db is being
# targeted, with the credentials portion masked.
if [[ -z "${DIRECT_URL:-}" ]]; then
  export DIRECT_URL="${DATABASE_URL}"
  echo "[migrate-deploy] DIRECT_URL not set: using DATABASE_URL (no pooler assumed)."
fi
MASKED_TARGET="$(printf '%s' "$DIRECT_URL" | sed -E 's#^([a-zA-Z]+://)[^@]*@#\1***:***@#')"
echo "[migrate-deploy] Target (DIRECT_URL, credentials masked): ${MASKED_TARGET}"

if [[ "${NODE_ENV:-}" != "production" ]]; then
  echo "[migrate-deploy] WARNING: NODE_ENV is '${NODE_ENV:-<unset>}', not 'production'." >&2
  echo "[migrate-deploy] This script itself works the same either way (migrate deploy" >&2
  echo "[migrate-deploy] is safe to run in any environment), but if you intended to hit" >&2
  echo "[migrate-deploy] a production database, double check your environment before continuing." >&2
fi

# Resolve the repo root regardless of the caller's current directory, so
# `prisma migrate deploy` finds prisma/schema.prisma (script lives at
# apps/api/scripts/, schema lives at <root>/prisma/schema.prisma).
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../../.." && pwd)"
SCHEMA_PATH="${REPO_ROOT}/prisma/schema.prisma"

if [[ ! -f "${SCHEMA_PATH}" ]]; then
  echo "[migrate-deploy] ERROR: schema not found at ${SCHEMA_PATH}." >&2
  exit 1
fi

echo "[migrate-deploy] Schema: ${SCHEMA_PATH}"
echo "[migrate-deploy] Running: npx prisma migrate deploy --schema=<schema path above>"

# --- The actual command --------------------------------------------------
# `migrate deploy`: applies pending migrations from prisma/migrations/,
# non-interactively, in transaction-per-migration order. No prompts, no
# schema-drift detection/reset, no `db push`. Exits non-zero on any
# failure (partial application of a single migration is rolled back by
# Postgres transaction semantics; a migration file that already failed
# once is marked failed and must be resolved by a human before retrying —
# see Prisma's `migrate resolve`, deliberately NOT wrapped here, since
# resolving a failed migration is exactly the kind of decision root
# CLAUDE.md gate 4.1 reserves for explicit founder approval, not a script
# default).
(cd "${REPO_ROOT}" && npx prisma migrate deploy --schema="${SCHEMA_PATH}")

echo "[migrate-deploy] Done."
