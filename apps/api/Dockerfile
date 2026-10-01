# syntax=docker/dockerfile:1
#
# Multi-stage image for apps/api (Express + TypeScript + Prisma).
#
# Hito 15 (docs/hitos/15d_security_deploy_artifacts.md): LOCAL / REFERENCE
# ARTIFACT ONLY. Built and smoke-tested on the developer's machine against
# the local `core-reservas-db` Postgres container. NEVER pushed to a real
# registry and NEVER run against a real cloud provider — the founder has
# paused all infra spend (see docs/hitos/14a_deployment_topology_cto.md).
#
# This is an npm-workspaces monorepo (`apps/*`, `packages/*`), so the build
# context MUST be the REPO ROOT, not apps/api/:
#
#   docker build -f apps/api/Dockerfile -t core-reservas-api:local .
#
# Runtime env vars (never baked into the image, always passed at `docker run`
# time, see apps/api/CLAUDE.md and root CLAUDE.md section 4):
#   DATABASE_URL, DIRECT_URL (only for migrations), JWT_SECRET, PLATFORM_API_KEY, PORT (default 4000),
#   NODE_ENV, TRUST_PROXY, DASHBOARD_ORIGIN, RESEND_API_KEY, RESEND_FROM_EMAIL,
#   PORTAL_BASE_URL, PLATFORM_NAME (see .env.example for the full list).

FROM node:24-slim AS build
WORKDIR /repo

# Install ALL workspace deps (including devDependencies: tsc/prisma CLI are
# needed to build) before copying source, so this layer caches on lockfile
# changes only.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/types/package.json packages/types/package.json
RUN npm ci

COPY packages ./packages
COPY apps/api ./apps/api
COPY prisma ./prisma

RUN npx prisma generate
RUN npm run build:server

FROM node:24-slim AS runtime
ENV NODE_ENV=production
WORKDIR /repo

# Non-root user (approval gate 4.3 scope note: this is a NEW deploy artifact,
# not a change to existing auth/RBAC/middleware code).
RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs apiuser

# Known limitation (declared honestly, see docs/hitos/15d_...): this copies
# the FULL node_modules from the build stage, including devDependencies.
# Running `npm ci --omit=dev` in a separate stage would need its own
# `prisma generate` (the generated client + engine binary live under
# node_modules) which turned out fragile to reproduce byte-for-byte across
# stages; correctness was prioritized over image size for this first
# reference artifact. A slimmer image is a legitimate future improvement,
# not attempted here.
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/apps/api/dist ./apps/api/dist
COPY --from=build /repo/apps/api/package.json ./apps/api/package.json
COPY --from=build /repo/prisma ./prisma
# `packages/types` is an npm workspace: `node_modules/@core-reservas/types`
# is a symlink to `../../packages/types` (real path, verified with
# `readlink` in the built image). Without copying `packages/` into the
# runtime stage too, that symlink points at nothing and the process fails
# at require-time with `Cannot find module '@core-reservas/types'` — found
# by actually running this image, not assumed; see
# docs/hitos/15d_security_deploy_artifacts.md.
COPY --from=build /repo/packages ./packages

USER apiuser
EXPOSE 4000
CMD ["node", "apps/api/dist/server.js"]
