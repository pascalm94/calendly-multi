# ─── Stage 1: Build ───────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

# Copy workspace manifests
COPY package.json package-lock.json tsconfig.base.json ./
COPY frontend/package.json frontend/tsconfig.json ./frontend/
COPY shared/package.json shared/tsconfig.json ./shared/
COPY backend/package.json ./backend/

# Install all dependencies
RUN npm ci

# Copy source code
COPY shared/ ./shared/
COPY frontend/ ./frontend/

# Build the React app (Vite)
RUN npm run build --workspace=frontend

# ─── Stage 2: Nginx ───────────────────────────────────────────────────────────
FROM nginx:stable-alpine AS production

# Copy static build output
COPY --from=builder /app/frontend/dist /usr/share/nginx/html

# Nginx config HTTP simple — Traefik gère le TLS en amont
COPY nginx/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
