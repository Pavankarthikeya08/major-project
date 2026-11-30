FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
COPY backend/prisma backend/prisma
RUN npm ci && npm --workspace backend exec prisma generate

FROM base AS backend
COPY backend/src backend/src
CMD ["npm", "--workspace", "backend", "start"]

FROM base AS build
COPY frontend frontend
ENV VITE_API_URL=/api
RUN npm run build

FROM nginx:alpine AS web
COPY infrastructure/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
