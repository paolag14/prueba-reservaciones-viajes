# Etapa 1: Construcción
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci

COPY . .
RUN npx prisma generate
RUN npm run build
RUN npx tsc prisma/seed.ts --outDir prisma --module commonjs --target es2021 --esModuleInterop --ignoreConfig

# Etapa 2: Producción ligera
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

# Instalar OpenSSL requerido por Prisma en Alpine
RUN apk add --no-cache openssl

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma

# Seguridad: ejecutar como usuario no-root (node ya viene creado en node:alpine)
RUN chown -R node:node /app
USER node

EXPOSE 3000
CMD ["node", "dist/main"]