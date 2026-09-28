# syntax=docker/dockerfile:1
#
# Multi-stage image for apps/web (Next.js 16, App Router, `next build` +
# `next start`).
#
# Hito 15 (docs/hitos/15d_security_deploy_artifacts.md): LOCAL / REFERENCE
# ARTIFACT ONLY, same status as apps/api/Dockerfile. Built and smoke-tested
# on the developer's machine only. NEVER pushed to a real registry and
# NEVER run against a real cloud provider — the founder has paused all
# infra spend (see docs/hitos/14a_deployment_topology_cto.md, Opcion A:
# this image is meant to run as the `apps/web` process behind a single
# edge proxy on one VPS, alongside apps/api's image and Postgres).
#
# This is an npm-workspaces monorepo (`apps/*`, `packages/*`), so — same
# rule as apps/api/Dockerfile — the build context MUST be the REPO ROOT,
# not apps/web/:
#
#   docker build -f apps/web/Dockerfile -t core-reservas-web:local \
#     --build-arg API_ORIGIN=http://core-reservas-api:4000 .
#
# API_ORIGIN and the `/api/:path*` rewrite (apps/web/next.config.ts,
# documented there and in apps/api/CLAUDE.md "Endurecimiento previo al
# piloto" / S-1): per that comment, the rewrite destination is fixed at
# `next build` time, NOT re-read by `next start` at container startup —
# so unlike apps/api's runtime env vars, changing where apps/api lives
# means REBUILDING this image, not just restarting the container with a
# different `docker run -e`. The build arg above is threaded into the
# build stage for exactly that reason. If a future measurement finds that
# `next start` actually does re-read it at boot in this Next version, this
# comment is the place to correct — do not assume either way without
# testing (see apps/api/CLAUDE.md, "Endurecimiento" section, for how the
# original finding was measured).
#
# Runtime env vars actually read at `next start` time (see .env.example
# and apps/web/next.config.ts):
#   PORT (Next reads $PORT itself; default 3000), NODE_ENV=production (set
#   below). apps/web holds no secrets today (no DB credentials, no API
#   keys) — this image has no PII/secret-printing concern of its own,
#   unlike apps/api's Dockerfile.

FROM node:24-slim AS build
WORKDIR /repo

# Install ALL workspace deps (including devDependencies: the Next/ESLint/
# TypeScript CLIs are needed to build) before copying source, so this
# layer caches on lockfile changes only — mirrors apps/api/Dockerfile.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/types/package.json packages/types/package.json
RUN npm ci

COPY packages ./packages
COPY apps/web ./apps/web

# Baked into the build output (see the header comment above).
ARG API_ORIGIN
ENV API_ORIGIN=${API_ORIGIN}

RUN npm run build:client

FROM node:24-slim AS runtime
ENV NODE_ENV=production
WORKDIR /repo

# Non-root user (approval gate 4.3 scope note: this is a NEW deploy
# artifact, not a change to existing auth/RBAC/middleware code).
RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs webuser

# Known limitation, same tradeoff as apps/api/Dockerfile and for the same
# reason: this copies the FULL node_modules from the build stage
# (including devDependencies, i.e. the `next` CLI itself, needed to run
# `next start`) instead of a separately pruned `npm ci --omit=dev` stage.
# A slimmer image (e.g. adopting Next's `output: "standalone"`, which
# apps/web/next.config.ts does not currently set) is a legitimate future
# improvement, not attempted here.
COPY --from=build /repo/node_modules ./node_modules
COPY --from=build /repo/apps/web/.next ./apps/web/.next
COPY --from=build /repo/apps/web/public ./apps/web/public
COPY --from=build /repo/apps/web/package.json ./apps/web/package.json
COPY --from=build /repo/apps/web/next.config.ts ./apps/web/next.config.ts
COPY --from=build /repo/packages ./packages

USER webuser
EXPOSE 3000
# `npm start -w apps/web` (the obvious choice, matching apps/web/package.json's
# own "start" script) was tried first and FAILS here: `npm -w` needs the
# root workspace package.json, which this runtime stage deliberately does
# NOT copy (see the COPY list above — only apps/web's own files). Found by
# actually running this image (`npm error ENOENT ... /repo/package.json`),
# not assumed; see docs/hitos/15d_security_deploy_artifacts.md. Invoking
# the `next` binary directly with the app directory as its positional
# argument sidesteps npm's workspace resolution entirely — it only needs
# node_modules (present, copied above) and apps/web/.next (present).
CMD ["node_modules/.bin/next", "start", "apps/web"]
