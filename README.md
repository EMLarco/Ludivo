# Ludivo — plataforma distribuida de gamificación educativa con IA

Plataforma educativa distribuida con IA. Monorepo pnpm: microservicios polyglot (en migración desde NestJS 10) + React/Vite, con Traefik, gRPC, RabbitMQ, Redis, OpenTelemetry/Jaeger y Prometheus/Grafana.
Especificación: [docs/eduquest-ai-fase1-v2.0-final.md](docs/eduquest-ai-fase1-v2.0-final.md)

## Requisitos
Docker con Compose v2, GNU make y curl. Nada más para levantar el sistema: cada servicio
compila y corre sus tests dentro de su imagen. Para regenerar stubs (`make proto`): Node 22 + pnpm 9.

| Servicio | Stack | HTTP | gRPC |
|---|---|---|---|
| auth-service | Java 21 + Spring Boot 3.3 | 3001 | 50051 |
| question-service | Python 3.12 + FastAPI | 3002 | 50052 |
| game-service | Go 1.26 + Fiber v2 | 3003 | — |
| results-service | C# .NET 8 + ASP.NET Core | 3004 | 50056 |
| profile-service | Node 22 + NestJS 10 | 3005 | 50055 |
| frontend | React 18 + Vite + Tailwind | 5173 | — |

## Quick-start
```bash
make up        # copia .env.example -> .env si falta, construye (con tests) y levanta todo
make health    # /api/{auth,sessions,game,profile,results}/health vía gateway + frontend
make test      # reconstruye todas las imágenes; cada build corre los tests de su servicio
make ps
```
Desde cero: `make clean && make up && make health`.

## Demo del avance
1. Docente: http://localhost:5173 → "Soy docente" → regístrate, genera una sesión, publícala y abre la sala.
2. Jugadores: en otro navegador (o ventana de incógnito) http://localhost:5173/join con el código, como invitado o estudiante.
3. Docente: "Iniciar Sandbox". Preguntas, ranking en vivo y podio.

Mismo flujo automatizado contra el gateway (Node ≥ 22): `node scripts/e2e.mjs`.
Fase 2 (perfil, cosméticos, votación, monedas, historial, migración invitado→estudiante, traza en Jaeger): `node scripts/e2e-fase2.mjs`.
Las trazas que cruzan servicios están en Jaeger: servicio `game-service`, operación `/api/game/join`.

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
`make proto` · `make up` · `make down` · `make test` · `make health` · `make logs` · `make ps` · `make clean`
