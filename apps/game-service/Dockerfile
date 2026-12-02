# Contexto de build: raíz del repo (ver docker-compose.yml)
FROM golang:1.26-alpine AS build
WORKDIR /src
COPY apps/game-service/go.mod apps/game-service/go.sum ./
RUN go mod download
COPY apps/game-service/ .
# Los tests corren en el build: si fallan, `docker compose build` falla.
RUN go vet ./... && go test ./... && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/game-service ./cmd

FROM alpine:3.20 AS runtime
COPY --from=build /out/game-service /usr/local/bin/game-service
ENV PORT=3003
EXPOSE 3003
USER 1000
CMD ["game-service"]
