# syntax=docker/dockerfile:1
# shared: static-site.Dockerfile v1.0.0 (tamer196/tamer196.github.io/shared)
ARG NODE_IMAGE=node:24.23.0-alpine3.25
# 1.31 (mainline), not the shared 1.30.6 pin: 1.30.6 carries 6 open nginx CVEs (fixed in 1.30.7, not yet published as an image).
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.31.7-alpine3.24

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build:pages

FROM ${NGINX_IMAGE} AS runtime
# BUILD_DIR: Pages artifact folder; BASE_PATH: "/" or "/<repo>/" (same values as in ci.yml)
ARG BUILD_DIR=dist
ARG BASE_PATH=/
ENV BASE_PATH=${BASE_PATH}
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/${BUILD_DIR} /usr/share/nginx/html${BASE_PATH}
# Pick up Alpine security fixes published after the base image was built (nginx, openssl, zlib, ...),
# so the image scan stays green; the base tag alone is stale within weeks.
USER root
RUN apk upgrade --no-cache
# nginx-unprivileged already runs as uid 101; say so, so scanners (Trivy DS-0002) see a non-root user.
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD ["sh", "-c", "wget -q -O /dev/null \"http://127.0.0.1:8080${BASE_PATH}\""]
