# syntax=docker/dockerfile:1

FROM node:20-slim AS base

# Instalar OpenSSL para que Prisma/MongoDB Atlas funcionen
RUN apt-get update -y && apt-get install -y openssl && apt-get clean

WORKDIR /app

FROM base AS deps
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npm cache clean --force

FROM base AS runner
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
EXPOSE 3000
CMD ["npm", "run", "start"]