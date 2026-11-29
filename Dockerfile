# AURA is a static site: build dist/ with Node, then serve it with nginx.
FROM node:22-alpine AS build
WORKDIR /app
# Playwright is a test-only devDependency; the build never needs its browsers.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
