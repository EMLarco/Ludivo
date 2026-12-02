# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM node:22-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter frontend...
ARG VITE_API_URL=http://localhost:8080/api
ARG VITE_WS_URL=ws://localhost:8080/game
ENV VITE_API_URL=$VITE_API_URL VITE_WS_URL=$VITE_WS_URL
RUN pnpm --filter frontend test && pnpm --filter frontend build

FROM node:22-alpine AS runtime
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo/package.json /repo/pnpm-lock.yaml /repo/pnpm-workspace.yaml /repo/.npmrc ./
COPY --from=build /repo/apps/frontend/package.json apps/frontend/
RUN pnpm install --prod --frozen-lockfile --filter frontend...
COPY --from=build /repo/apps/frontend/dist apps/frontend/dist
COPY --from=build /repo/apps/frontend/vite.config.ts apps/frontend/
# vite preview escribe un .mjs temporal junto a vite.config.ts
RUN chown node:node apps/frontend
WORKDIR /repo/apps/frontend
EXPOSE 5173
USER node
CMD ["node_modules/.bin/vite", "preview", "--host", "--port", "5173"]
