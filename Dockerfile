# Multi-stage production Dockerfile for ClinicWorks Web App (Backend API + React SPA)
# Node.js 24 LTS | Non-root runtime | Azure Web App / Container Apps / ACR ready

FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY apps/functions/package.json apps/functions/

RUN npm ci --ignore-scripts

COPY packages/shared packages/shared
COPY apps/backend apps/backend
COPY apps/frontend apps/frontend

RUN npm run build:shared && npm run build:backend && npm run build:frontend

FROM node:24-alpine AS prod-deps
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY apps/functions/package.json apps/functions/

RUN npm ci --omit=dev --ignore-scripts --workspace=@clinicworks/shared --workspace=@clinicworks/backend

FROM node:24-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=4000 \
    BACKEND_HOST=0.0.0.0 \
    SERVE_FRONTEND_STATIC=true

RUN addgroup -S clinicworks && adduser -S clinicworks -G clinicworks

COPY --chown=clinicworks:clinicworks package.json ./
COPY --chown=clinicworks:clinicworks packages/shared/package.json packages/shared/
COPY --chown=clinicworks:clinicworks apps/backend/package.json apps/backend/
COPY --chown=clinicworks:clinicworks --from=prod-deps /app/node_modules ./node_modules
COPY --chown=clinicworks:clinicworks --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --chown=clinicworks:clinicworks --from=builder /app/packages/shared/src/database/migrations ./packages/shared/dist/database/migrations
COPY --chown=clinicworks:clinicworks --from=builder /app/apps/backend/dist ./apps/backend/dist
COPY --chown=clinicworks:clinicworks --from=builder /app/apps/frontend/dist ./apps/frontend/dist

RUN mkdir -p /app/uploads && chown clinicworks:clinicworks /app/uploads

USER clinicworks
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-4000}/api/health" || exit 1

CMD ["node", "apps/backend/dist/server.js"]
