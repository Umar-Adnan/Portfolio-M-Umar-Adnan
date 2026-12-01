# ==============================================================================
# Stage 1: Build Stage (Node 22 Alpine)
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependency manifests first for optimal Docker layer caching
COPY package.json package-lock.json ./

# Deterministic, clean install
RUN npm ci --no-audit --no-fund

# Copy project source & static assets
COPY . .

# Build optimized production bundle into /app/dist
RUN npm run build

# ==============================================================================
# Stage 2: Production Runtime Stage (Nginx Alpine)
# ==============================================================================
FROM nginx:1.27-alpine AS runner

# Remove default Nginx site config and prepare snippets directory
RUN rm -f /etc/nginx/conf.d/default.conf && mkdir -p /etc/nginx/snippets

# Copy custom security, compression & caching Nginx config
COPY nginx.security.conf /etc/nginx/snippets/security-headers.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled static production bundle from Stage 1
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
