# syntax=docker/dockerfile:1

# Keep this in step with "engines" in package.json and the Node version in .github/workflows.
ARG NODE_IMAGE=node:26.15.1-trixie-slim

# Compiles the web app and the server. Runs on the build machine's own platform, because the
# result does not depend on the target platform.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
RUN npm run build

# Installs the runtime packages of the server. The native packages ship prebuilt binaries, so npm
# only has to pick the files for the target platform and nothing needs a compiler.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS packages
ARG TARGETARCH
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund --workspace @atrium/server \
      --os=linux --libc=glibc --cpu="$([ "$TARGETARCH" = amd64 ] && echo x64 || echo "$TARGETARCH")" \
  # Only the SVG files and the search words of the icon package are used.
  && rm -rf node_modules/lucide-static/dist node_modules/lucide-static/font \
  # Fail here, and not on a user's machine, if a native package has no file for this platform.
  && ls node_modules/@node-rs | grep -q argon2-linux

FROM ${NODE_IMAGE} AS runtime
LABEL org.opencontainers.image.title="Atrium" \
      org.opencontainers.image.description="Self-hosted homepage and status dashboard" \
      org.opencontainers.image.authors="Nicholas D" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.source="https://github.com/nddtx/atrium"

# The plain copy has no file capabilities. Ping then uses unprivileged ICMP sockets, which also
# work when all capabilities are dropped.
RUN apt-get update \
  && apt-get install -y --no-install-recommends iputils-ping tzdata \
  && cp "$(command -v ping)" /usr/local/bin/ping \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data /config \
  && chown node:node /data

WORKDIR /app
COPY --from=packages /app/node_modules node_modules
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/web/dist apps/web/dist
COPY apps/server/package.json apps/server/
COPY apps/server/drizzle apps/server/drizzle
COPY docker/healthcheck.js docker/
COPY LICENSE ./

ENV NODE_ENV=production
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "docker/healthcheck.js"]
CMD ["node", "--enable-source-maps", "apps/server/dist/index.js"]
