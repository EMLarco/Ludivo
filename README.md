# Ludivo — plataforma distribuida de gamificación educativa con IA

Plataforma educativa distribuida con IA. Monorepo pnpm: microservicios polyglot (en migración desde NestJS 10) + React/Vite, con Traefik, gRPC, RabbitMQ, Redis, OpenTelemetry/Jaeger y Prometheus/Grafana.
Especificación: [docs/eduquest-ai-fase1-v2.0-final.md](docs/eduquest-ai-fase1-v2.0-final.md) · Reglas: [CLAUDE.md](CLAUDE.md) · Roadmap: [PROMPT_MAESTRO.md](PROMPT_MAESTRO.md)

## Requisitos
Node 20, pnpm 9 (`.tool-versions`), Docker con Compose v2, GNU make. (`buf` se instala como devDependency de `packages/shared-grpc`.)

## Quick-start
```bash
pnpm install
make proto     # genera stubs gRPC en packages/shared-grpc/src/generated
make test      # tests Jest de cada servicio
make up        # copia .env.example -> .env si falta, construye y levanta todo
make ps
curl http://localhost:8080/api/auth/health
```

## URLs
| | |
|---|---|
| Frontend | http://localhost:5173 |
| Gateway (Traefik) | http://localhost:8080 · dashboard http://localhost:8081 |
| Jaeger | http://localhost:16686 |
| Prometheus | http://localhost:9090 |
| Grafana | http://localhost:3000 |
| RabbitMQ UI | http://localhost:15672 (eduquest / eduquest) |

Puertos directos de servicios (3001–3005) solo en `docker-compose.dev.yml` (usado por `make up`).

## Comandos
`make proto` · `make up` · `make down` · `make test` · `make logs` · `make ps`
