FROM node:22-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./

RUN npm ci --omit=dev

COPY --chown=node:node src ./src

RUN mkdir -p logs uploads \
    && chown -R node:node logs uploads

USER node

EXPOSE 8080

CMD ["npm", "start"]