# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter game-service...
RUN pnpm --filter game-service build

FROM node:20-alpine AS runtime
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo/package.json /repo/pnpm-lock.yaml /repo/pnpm-workspace.yaml /repo/.npmrc ./
COPY --from=build /repo/apps/game-service/package.json apps/game-service/
RUN pnpm install --prod --frozen-lockfile --filter game-service...
COPY --from=build /repo/apps/game-service/dist apps/game-service/dist
WORKDIR /repo/apps/game-service
ENV PORT=3003
EXPOSE 3003
USER node
CMD ["node", "dist/main.js"]
