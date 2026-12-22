FROM node:24.24.0-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Runs as an unprivileged user and listens on 8080.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine
# Where /api/ is forwarded: scheme, host and port only.
ENV API_UPSTREAM=http://api:3000
# Lets Nginx resolve the upstream at request time, and limits what the
# template may substitute.
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER=^(API_UPSTREAM|NGINX_LOCAL_RESOLVERS)$
COPY docker/nginx/default.conf.template /etc/nginx/templates/
COPY docker/nginx/security-headers.conf /etc/nginx/snippets/
# Run by the image's entrypoint before Nginx starts.
COPY --chmod=755 docker/nginx/05-check-upstream.sh /docker-entrypoint.d/
COPY --from=build /app/dist /usr/share/nginx/html
HEALTHCHECK --interval=10s --timeout=3s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:8080/healthz || exit 1
