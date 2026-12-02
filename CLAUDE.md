# Ludivo — plataforma distribuida polyglot de gamificación educativa con IA

Proyecto de tesis (Aplicaciones Distribuidas). Roadmap día a día: `PROMPT_MAESTRO.md`.
Especificación funcional previa (monolingual NestJS, aún válida para dominio/contratos): `docs/eduquest-ai-fase1-v2.0-final.md`.

> Decisión 2026-12-02: el proyecto pasa a **polyglot** desde Fase 0. Los servicios NestJS actuales
> en `apps/*` se reemplazan uno a uno en los Días 3-7 de `PROMPT_MAESTRO.md`.

## Stack
| Servicio | Lenguaje / framework | HTTP | gRPC |
|---|---|---|---|
| auth-service | Java 21 + Spring Boot 3.3 | 3001 | 50051 |
| question-service | Python 3.12 + FastAPI | 3002 | 50052 |
| game-service | Go 1.26 + Fiber v2 + Gorilla/WS (1.23 ya no compila con OTel/gRPC actuales) | 3003 | — |
| results-service | C# .NET 8 + ASP.NET Core | 3004 | 50056 |
| profile-service | Node 22 + NestJS 10 | 3005 | 50055 |
| frontend | React 18 + Vite + TS + Tailwind | 5173 | — |

Gateway Traefik: 8080 (dashboard 8081) · Jaeger: 16686 · RabbitMQ UI: 15672 · Prometheus: 9090 · Grafana: 3000
Middleware: Traefik v3, gRPC + protobuf (buf), RabbitMQ 3.13, Redis 7, OpenTelemetry + Jaeger, Prometheus + Grafana.
BD: PostgreSQL 16 (una BD por servicio).

## Reglas
- No inventes contratos: los `.proto` de `proto/` son la fuente de verdad. No cambiarlos sin avisar.
- Comunicación entre servicios: gRPC, no REST interno.
- RabbitMQ con confirm channel + DLQ.
- OpenTelemetry en cada servicio desde el primer commit.
- Ante una duda, pregunta antes de improvisar.
- Cada commit debe pasar `docker compose build` y los tests del servicio modificado.
- Commits: `day N: <descripción>`.

## Comandos
`make proto` · `make up` · `make down` · `make test` · `make logs` · `make ps`
