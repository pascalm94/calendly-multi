# ─── Stage 1: Build ───────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

# Copy workspace manifests (needed for npm workspaces resolution)
COPY package.json package-lock.json tsconfig.base.json ./
COPY backend/package.json backend/tsconfig.json ./backend/
COPY shared/package.json shared/tsconfig.json ./shared/
COPY frontend/package.json ./frontend/

# Install all dependencies (dev included — needed for tsc, prisma CLI)
RUN npm ci

# Copy source code
COPY shared/ ./shared/
COPY backend/ ./backend/

# Generate Prisma client then compile TypeScript
WORKDIR /app/backend
RUN npx prisma generate && npx tsc

# ─── Stage 2: Production ──────────────────────────────────────────────────────
FROM node:20-alpine AS production
WORKDIR /app

# Re-install only production dependencies
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY shared/package.json ./shared/
COPY frontend/package.json ./frontend/
RUN npm ci --omit=dev && npm cache clean --force

# Copy compiled backend
COPY --from=builder /app/backend/dist ./backend/dist

# Copy Prisma schema (needed for migrate deploy)
COPY --from=builder /app/backend/prisma ./backend/prisma

# Copy generated Prisma client (overrides the ungenerated @prisma/client from npm ci)
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma

# Copy Prisma CLI explicitly (it's a devDep but required for migrate deploy at startup)
COPY --from=builder /app/node_modules/prisma ./node_modules/prisma
COPY --from=builder /app/node_modules/.bin/prisma ./node_modules/.bin/prisma

EXPOSE 3001

# Run migrations then start the server
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy --schema=./backend/prisma/schema.prisma && node backend/dist/index.js"]
