# ─── Stage 1: Build ───────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

# Copy workspace manifests
COPY package.json package-lock.json ./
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

# Copy Nginx config template — l'image officielle traite les *.conf.template
# via envsubst au démarrage (variable ${DOMAIN} injectée depuis l'environnement)
COPY nginx/nginx.conf.template /etc/nginx/templates/default.conf.template

EXPOSE 80 443
CMD ["nginx", "-g", "daemon off;"]
