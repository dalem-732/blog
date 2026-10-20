# syntax=docker/dockerfile:1

# --- dependencies (cache until package-lock changes) ---
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# --- production static build (VITE_* baked in at build time) ---
FROM deps AS build
WORKDIR /app

COPY tsconfig.json tsconfig.build.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src

ARG VITE_BASE_URL=http://localhost:8000
ARG VITE_WS_BASE_URL=
ARG VITE_USE_CHAT_MOCK=
ARG VITE_DEV_CHAT_POST_ID=

ENV VITE_BASE_URL=${VITE_BASE_URL} \
	VITE_WS_BASE_URL=${VITE_WS_BASE_URL} \
	VITE_USE_CHAT_MOCK=${VITE_USE_CHAT_MOCK} \
	VITE_DEV_CHAT_POST_ID=${VITE_DEV_CHAT_POST_ID}

RUN npx tsc -p tsconfig.build.json && npx vite build

# --- runtime: nginx + dist only (no Node, no tests, no sources) ---
FROM nginx:1.27-alpine AS production
ARG NGINX_CONF=docker/nginx.conf
COPY ${NGINX_CONF} /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
	CMD wget -q --spider http://127.0.0.1/ || exit 1

# --- dev: Vite HMR (optional profile in compose) ---
FROM deps AS dev
WORKDIR /app
COPY tsconfig.json tsconfig.build.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
