FROM node:20-slim AS base

RUN apt-get update && apt-get install -y --no-install-recommends \
  openssl \
  ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY scripts ./scripts

RUN npm ci --omit=dev

COPY . .

RUN node scripts/prepare-prisma.cjs && npm run build \
  && mkdir -p .next/standalone/.next \
  && cp -r .next/static .next/standalone/.next/static \
  && cp -r public .next/standalone/public \
  && cp -r models .next/standalone/models \
  && cp -r prisma .next/standalone/prisma \
  && cp -r scripts .next/standalone/scripts

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
RUN mkdir -p /app/storage /app/public/uploads /app/.vowlens /app/backups \
  && chown -R nextjs:nodejs /app

USER nextjs

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV VOWLENS_AUTO_DB_PUSH=true

EXPOSE 3000

CMD ["sh", "-c", "node scripts/prepare-prisma.cjs && exec node .next/standalone/server.js"]
