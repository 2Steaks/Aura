# AURA is a static site: build dist/ with Node, then serve it with nginx.
FROM node:22-alpine AS build
WORKDIR /app
# Playwright is a test-only devDependency; the build never needs its browsers.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
# Retry flaky registry connections, and keep npm's download cache between builds so a retry
# (or the next deploy) only fetches what it hasn't already got.
RUN --mount=type=cache,target=/root/.npm \
    for attempt in 1 2 3; do \
      npm ci --no-audit --no-fund --fetch-retries=5 \
        --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 && exit 0; \
      echo "npm ci failed (attempt $attempt), retrying"; sleep 10; \
    done; exit 1
COPY . .
# Where piece recordings are served from (an R2 bucket's public domain; a Coolify build variable).
ARG VITE_PIECES_BASE_URL=""
ENV VITE_PIECES_BASE_URL=$VITE_PIECES_BASE_URL
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
