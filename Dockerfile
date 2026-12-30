# Imagem para rodar o site num servidor próprio (Docker/Portainer), fora do Cloudflare Workers.
# O build precisa das variáveis de produção (APP_URL, NEXT_PUBLIC_R2_PUBLIC_URL, DATABASE_URL...),
# que entram como secret de build e não ficam gravadas na imagem:
#   docker build --network host --secret id=env,src=.env -t negocio-do-bem:latest .

FROM node:24-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json .npmrc prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

FROM deps AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN --mount=type=secret,id=env,required=true \
    set -a && . /run/secrets/env && set +a && npm run build

# Migrações (prisma migrate deploy) com o CLI completo:
#   docker build --target migrar -t negocio-do-bem-migrar:latest .
FROM deps AS migrar
COPY prisma ./prisma
CMD ["npx", "prisma", "migrate", "deploy"]

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/robots.txt || exit 1
CMD ["node", "server.js"]
