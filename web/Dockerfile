# syntax=docker/dockerfile:1
# shared: static-site.Dockerfile v1.0.2 (tamer196/tamer196.github.io/shared)
# Images are written inline so Dependabot (docker ecosystem) can propose new tags; it cannot read ARG defaults.
# nginx 1.31 (mainline), not 1.30.6: 1.30.6 has open fixed nginx CVEs (1.30.7 is not published as an image).
FROM node:24.24.0-alpine3.25 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build:pages

FROM nginxinc/nginx-unprivileged:1.31.7-alpine3.24 AS runtime
# A static site uses none of the optional nginx modules: drop them (fewer packages, fewer CVEs). Then pick up Alpine fixes
# published after the base image was built (openssl, zlib, busybox, ...). nginx itself stays pinned by the base tag.
USER root
RUN apk del --no-cache nginx-module-geoip nginx-module-image-filter nginx-module-njs nginx-module-xslt \
 && apk upgrade --no-cache
# nginx-unprivileged already runs as uid 101; say so, so scanners (Trivy DS-0002) see a non-root user. Keep this line.
USER 101
# BUILD_DIR: Pages artifact folder; BASE_PATH: "/" or "/<repo>/" (same values as in ci.yml)
ARG BUILD_DIR=dist
ARG BASE_PATH=/
ENV BASE_PATH=${BASE_PATH}
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/${BUILD_DIR} /usr/share/nginx/html${BASE_PATH}
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD ["sh", "-c", "wget -q -O /dev/null \"http://127.0.0.1:8080${BASE_PATH}\""]
