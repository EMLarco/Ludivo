# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter auth-service...
RUN pnpm --filter auth-service build

FROM node:20-alpine AS runtime
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo/package.json /repo/pnpm-lock.yaml /repo/pnpm-workspace.yaml /repo/.npmrc ./
COPY --from=build /repo/apps/auth-service/package.json apps/auth-service/
RUN pnpm install --prod --frozen-lockfile --filter auth-service...
COPY --from=build /repo/apps/auth-service/dist apps/auth-service/dist
WORKDIR /repo/apps/auth-service
ENV PORT=3001
EXPOSE 3001
USER node
CMD ["node", "dist/main.js"]
