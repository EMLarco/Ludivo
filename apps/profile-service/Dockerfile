# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM node:22-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter profile-service...
RUN pnpm --filter profile-service test && pnpm --filter profile-service build

FROM node:22-alpine AS runtime
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo/package.json /repo/pnpm-lock.yaml /repo/pnpm-workspace.yaml /repo/.npmrc ./
COPY --from=build /repo/apps/profile-service/package.json apps/profile-service/
RUN pnpm install --prod --frozen-lockfile --filter profile-service...
COPY --from=build /repo/apps/profile-service/dist apps/profile-service/dist
COPY --from=build /repo/proto proto
WORKDIR /repo/apps/profile-service
ENV PORT=3005
EXPOSE 3005
USER node
CMD ["node", "dist/main.js"]
