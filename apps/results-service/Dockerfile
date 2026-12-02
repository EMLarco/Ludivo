# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter results-service...
RUN pnpm --filter results-service build

FROM node:20-alpine AS runtime
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo/package.json /repo/pnpm-lock.yaml /repo/pnpm-workspace.yaml /repo/.npmrc ./
COPY --from=build /repo/apps/results-service/package.json apps/results-service/
RUN pnpm install --prod --frozen-lockfile --filter results-service...
COPY --from=build /repo/apps/results-service/dist apps/results-service/dist
WORKDIR /repo/apps/results-service
ENV PORT=3004
EXPOSE 3004
USER node
CMD ["node", "dist/main.js"]
