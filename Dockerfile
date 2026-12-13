FROM node:20.19-bookworm-slim AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .

ARG VITE_API_BASE_URL=/api/v1
ARG VITE_STORAGE_BASE_URL=/storage
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_STORAGE_BASE_URL=$VITE_STORAGE_BASE_URL
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
