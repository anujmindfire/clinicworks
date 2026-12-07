FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/

RUN npm install

COPY packages/shared packages/shared
COPY apps/backend apps/backend

RUN npm run build:shared && npm run build:backend

FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
RUN addgroup -S clinicworks && adduser -S clinicworks -G clinicworks

COPY package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/src/database/migrations ./packages/shared/dist/database/migrations
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist

RUN mkdir -p /app/uploads && chown -R clinicworks:clinicworks /app

USER clinicworks
EXPOSE 4000

CMD ["sh", "-c", "node packages/shared/dist/database/migrate.js && node apps/backend/dist/server.js"]
