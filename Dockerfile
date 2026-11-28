# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/idnkit/package.json ./packages/idnkit/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM deps AS build
COPY tsconfig.json tsconfig.build.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
COPY packages/idnkit/src ./packages/idnkit/src
COPY packages/idnkit/tsconfig.build.json ./packages/idnkit/
# Client Prisma di-generate dari skema (tidak di-commit). `pnpm build` membangun paket idnkit
# lalu API; saat runtime, `idnkit` di-resolve ke packages/idnkit/dist (export default).
RUN pnpm db:generate && pnpm build

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/idnkit/package.json ./packages/idnkit/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --prod

FROM node:24-alpine AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
# packages/idnkit: package.json + node_modules (symlink dependensi) dari prod-deps, dist dari build.
COPY --from=prod-deps --chown=node:node /app/packages ./packages
COPY --from=build --chown=node:node /app/packages/idnkit/dist ./packages/idnkit/dist
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:3000/v1/health || exit 1
CMD ["node", "dist/server.js"]
