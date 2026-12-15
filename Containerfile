FROM docker.io/library/node:24-alpine AS builder

WORKDIR /src

COPY package.json package-lock.json tsconfig.json ./
COPY apps/web/package.json ./apps/web/
COPY apps/remote-api/package.json ./apps/remote-api/
COPY packages/api/package.json ./packages/api/
COPY packages/game-assets/package.json ./packages/game-assets/
COPY packages/mocks/package.json ./packages/mocks/
COPY packages/types/package.json ./packages/types/
COPY packages/utils/package.json ./packages/utils/

RUN npm ci --workspace=@pillage-first/web --include-workspace-root=false --no-audit --no-fund --engine-strict=false --include=optional

COPY CHANGELOG.md ./
COPY apps/web ./apps/web
COPY packages ./packages
COPY plugins/vite ./plugins/vite
COPY scripts/inject-graphics.ts scripts/generate-api-route-types.ts ./scripts/
COPY pocket/landing ./pocket/landing
COPY pocket/game-engine-worker.ts pocket/node-db-facade.ts pocket/vite.engine.config.ts ./pocket/

RUN mkdir -p .github/assets \
  && cp -R pocket/landing .github/assets/landing \
  && npm run inject-graphics \
  && VITE_API_URL=same-origin VITE_SERVER_STORAGE=true npm run build --workspace=@pillage-first/web \
  && npm exec --workspace=@pillage-first/web -- vite build --config /src/pocket/vite.engine.config.ts

FROM docker.io/library/node:24-alpine AS runtime-deps

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/remote-api/package.json ./apps/remote-api/

RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund --engine-strict=false --workspace=@pillage-first/remote-api --include-workspace-root=false

FROM docker.io/library/node:24-alpine

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DATA_DIR=/data

WORKDIR /app

COPY --from=runtime-deps /app/node_modules ./node_modules
COPY package.json ./
COPY apps/remote-api/package.json ./apps/remote-api/
COPY apps/remote-api/src ./apps/remote-api/src
COPY --from=builder /src/apps/web/build/client ./apps/web/build/client
COPY --from=builder /src/pocket/build/game-engine-worker.mjs ./pocket/build/game-engine-worker.mjs
COPY pocket/compression.ts pocket/config.ts pocket/handler.ts pocket/server.ts pocket/static.ts pocket/tavern.ts pocket/village-layout.ts pocket/worlds.ts ./pocket/

RUN rm -rf /app/apps/remote-api/src/__tests__ \
  && mkdir -p /data \
  && chown node:node /data

USER node
EXPOSE 8080

CMD ["node", "pocket/server.ts"]
