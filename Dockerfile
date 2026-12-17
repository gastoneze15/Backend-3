
# Etapa 1: Instalacion de dependencias
FROM node:22-bookworm-slim AS dependencies

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./

RUN npm ci --omit=dev


# Etapa 2: Imagen de produccion
FROM node:22-bookworm-slim AS production

WORKDIR /app

ENV NODE_ENV=production

COPY --chown=node:node package.json package-lock.json ./

COPY --from=dependencies --chown=node:node /app/node_modules ./node_modules

COPY --chown=node:node src ./src

RUN mkdir -p logs uploads \
    && chown -R node:node logs uploads

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/health', { signal: AbortSignal.timeout(4000) }).then(response => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
