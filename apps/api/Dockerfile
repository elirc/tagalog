# Aral API — build from the monorepo root:
#   docker build -f apps/api/Dockerfile -t aral-api .
#
# The API runs TypeScript directly through tsx (no separate compile step) and
# reads the compiled course catalog from packages/content/dist, so the image
# carries the workspace packages it imports plus that dist folder. Content is
# compiled in the builder stage — it takes several minutes, so it is done
# once at image build, never at container start.

FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate
WORKDIR /repo

# --- deps: only manifests first, so the install layer caches ---------------
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/content/package.json packages/content/
COPY packages/config/package.json packages/config/
RUN pnpm install --frozen-lockfile \
      --filter @aral/api... --filter @aral/content... --filter @aral/db...

# --- build: compile the course so lesson_xp.json + manifest exist ----------
FROM deps AS build
COPY packages ./packages
COPY apps/api ./apps/api
RUN pnpm --filter @aral/content build

# --- runtime ---------------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=3001
COPY --from=build /repo /repo
WORKDIR /repo/apps/api
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3001/health || exit 1
# migrations run as a separate release step:
#   docker run --rm -e DATABASE_URL=... aral-api pnpm --filter @aral/db migrate
CMD ["pnpm", "start"]
