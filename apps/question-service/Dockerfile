# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM node:20-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter question-service...
RUN pnpm --filter question-service build

FROM node:20-alpine AS runtime
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
ENV NODE_ENV=production
WORKDIR /repo
COPY --from=build /repo/package.json /repo/pnpm-lock.yaml /repo/pnpm-workspace.yaml /repo/.npmrc ./
COPY --from=build /repo/apps/question-service/package.json apps/question-service/
RUN pnpm install --prod --frozen-lockfile --filter question-service...
COPY --from=build /repo/apps/question-service/dist apps/question-service/dist
WORKDIR /repo/apps/question-service
ENV PORT=3002
EXPOSE 3002
USER node
CMD ["node", "dist/main.js"]
