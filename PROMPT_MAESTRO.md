# PROMPT_MAESTRO.md — Roadmap completo Ludivo

> Este archivo es el **plan día por día** del proyecto. Complementa a `CLAUDE.md` (reglas técnicas).
> **Regla de oro:** cada día es un bloque cerrado con entregable verificable. No se avanza al día siguiente sin cumplir el DoD del día.

---

## 1. Contexto del proyecto

**Ludivo** es una plataforma educativa distribuida polyglot de gamificación con IA.

- **Modo de trabajo:** unipersonal
- **Duración total:** 10 semanas (70 días hábiles aprox.)
- **Fase actual al arrancar:** Fase 0, Día 1
- **Objetivo final:** sistema funcional, demostrable, medible y defendible como tesis de Aplicaciones Distribuidas

**Filosofía:**
> Primero las bases (Fases 0-2), después los juegos (Fase 3+).
> El `SandboxModule` de Fase 1 valida el pipeline. Los juegos reales (Fishing, TrustNoOne, Jump) se añaden después sin tocar las bases.

---

## 2. Stack definitivo

| Servicio | Lenguaje | Framework | Puerto |
|---|---|---|---|
| auth-service | Java 21 | Spring Boot 3.3 + Spring Security | 3001 |
| question-service | Python 3.12 | FastAPI + Pydantic v2 | 3002 |
| game-service | Go 1.23 | Fiber v2 + Gorilla/WS | 3003 |
| results-service | C# .NET 8 | ASP.NET Core | 3004 |
| profile-service | Node.js 22 | NestJS 10 | 3005 |
| api-gateway | Go | Traefik v3 | 8080 |
| frontend | TypeScript 5 | React 18 + Vite 5 | 5173 |

**Middleware:** gRPC + protobuf · RabbitMQ · Redis · Traefik · OpenTelemetry + Jaeger · Prometheus + Grafana
**BD:** PostgreSQL 16 (5 esquemas: auth_db, question_db, game_db, profile_db, results_db)
**Contratos:** `buf` CLI para compilar `.proto` a 6 lenguajes

---

## 3. Estructura del repositorio

```
ludivo/
├── apps/
│   ├── api-gateway/          # Traefik v3
│   ├── auth-service/         # Java 21
│   ├── question-service/     # Python 3.12
│   ├── game-service/         # Go 1.23
│   ├── profile-service/      # Node.js 22
│   ├── results-service/      # C# .NET 8
│   └── frontend/             # React 18 + TS
├── proto/                    # Fuente de verdad gRPC
├── packages/                 # Tipos TS compartidos
├── infra/                    # Configs de middleware
├── docs/                     # ADRs, arquitectura
├── docker-compose.yml
├── Makefile
├── CLAUDE.md                 # Reglas técnicas
├── PROMPT_MAESTRO.md         # Este archivo (roadmap día a día)
└── README.md
```

---

## 4. Cómo trabajar (reglas de interacción)

### 4.1 Antes de cada día
- Claude lee `CLAUDE.md` y `PROMPT_MAESTRO.md`.
- El usuario dice: **"Fase X, Día Y"**.
- Claude muestra el **plan del día** (4-6 bullets).
- El usuario confirma. Claude implementa.

### 4.2 Reglas estrictas
1. No avanzar de día sin completar el DoD del día actual.
2. Si algo no está claro, preguntar antes de improvisar.
3. No cambiar contratos `.proto` sin avisar (afecta a 6 lenguajes).
4. No añadir features fuera del día actual.
5. Cada día termina con commit: `git commit -m "day N: <descripción>"`.
6. Si algo toma >4h sin avanzar, parar y replanificar.
7. Si un día se atrasa >1 día, aplicar el plan de recorte (§7).

---

## 5. Roadmap día por día

### FASE 0 — Fundación Polyglot (Días 1-10)

**Objetivo:** Repo con 6 toolchains, `.proto` compilando, Docker completo, 6 servicios con `/health` + OTel.

#### DÍA 1 — Contratos .proto + buf
**Plan:**
1. Crear los 6 `.proto` (common, auth, question, game, profile, results).
2. Crear `proto/buf.yaml` y `proto/buf.gen.yaml`.
3. Ejecutar `buf generate`.
4. Verificar que los 5 lenguajes generaron stubs.

**DoD:**
- [ ] `buf generate` corre sin errores
- [ ] `apps/game-service/gen/*.pb.go` existe
- [ ] `apps/auth-service/src/main/java/edu/eduquest/**/*.java` existe
- [ ] `apps/question-service/generated/*_pb2.py` existe
- [ ] `apps/profile-service/src/generated/*_pb.js` existe
- [ ] `apps/results-service/Generated/*.cs` existe

**Commit:** `day 1: proto contracts + buf config + generated stubs`

#### DÍA 2 — Docker Compose + Traefik + Middleware
**Plan:** `docker-compose.yml` con Traefik + PostgreSQL + Redis + RabbitMQ + Jaeger + Prometheus + Grafana; `apps/api-gateway/traefik.yml`; `apps/api-gateway/dynamic/routes.yml`; `infra/prometheus/prometheus.yml`; `.env.example`.

**DoD:**
- [ ] `docker compose up -d` levanta: traefik, postgres, redis, rabbitmq, jaeger, prometheus, grafana
- [ ] Traefik :8081, Jaeger :16686, RabbitMQ :15672, Grafana :3000, Prometheus :9090 responden

**Commit:** `day 2: docker-compose + traefik + middleware stack`

#### DÍA 3 — auth-service (Java) scaffold
**Plan:** `build.gradle.kts` (Spring Boot 3.3, gRPC, OTel, PostgreSQL, JWT, BCrypt); `AuthServiceApplication.java` + `/health`; OTel → Jaeger; `Dockerfile` multi-stage; añadir a compose.

**DoD:**
- [ ] `docker compose up auth-service` arranca sin errores
- [ ] `curl http://localhost:8080/api/auth/health` → 200
- [ ] Jaeger muestra traza `auth-service`
- [ ] Logs sin stacktraces

**Commit:** `day 3: auth-service (java) scaffold with health + otel`

#### DÍA 4 — question-service (Python) scaffold
**Plan:** `pyproject.toml` (FastAPI, uvicorn, grpcio, opentelemetry, openai, asyncpg, pika, pydantic); `app/main.py` + `/health`; OTel; `Dockerfile`; compose.

**DoD:**
- [ ] `docker compose up question-service` arranca
- [ ] `curl http://localhost:8080/api/sessions/health` → 200
- [ ] Jaeger muestra traza `question-service`

**Commit:** `day 4: question-service (python) scaffold with health + otel`

#### DÍA 5 — game-service (Go) scaffold
**Plan:** `go.mod` (Fiber, Gorilla/WS, gRPC, OTel, pgx, redis, amqp091, gobreaker); `cmd/main.go` + `/health`; OTel; `Dockerfile`; compose.

**DoD:**
- [ ] `curl http://localhost:8080/api/game/health` → 200
- [ ] `curl http://localhost:3003/health` → 200
- [ ] Jaeger muestra traza `game-service`

**Commit:** `day 5: game-service (go) scaffold with health + otel`

#### DÍA 6 — profile-service (Node) scaffold
**Plan:** `package.json` (NestJS, Prisma, @grpc/grpc-js, amqplib, @opentelemetry/*, ioredis); `main.ts`, `app.module.ts`, `health.controller.ts`; OTel; `Dockerfile`; compose.

**DoD:**
- [ ] `curl http://localhost:8080/api/profile/health` → 200
- [ ] Jaeger muestra traza `profile-service`

**Commit:** `day 6: profile-service (node) scaffold with health + otel`

#### DÍA 7 — results-service (C#) scaffold
**Plan:** `ResultsService.csproj` (AspNetCore, Grpc.AspNetCore, Npgsql, RabbitMQ.Client, OpenTelemetry); `Program.cs` + `/health`; OTel; `Dockerfile`; compose.

**DoD:**
- [ ] `curl http://localhost:8080/api/results/health` → 200
- [ ] Jaeger muestra traza `results-service`

**Commit:** `day 7: results-service (csharp) scaffold with health + otel`

#### DÍA 8 — frontend (React) scaffold
**Plan:** `package.json` (React 18, Vite, TS, Tailwind, Zustand, socket.io-client, axios); `main.tsx`, `App.tsx`; página que llama `/api/auth/health` vía gateway; `Dockerfile`; compose.

**DoD:**
- [ ] `curl http://localhost:5173` → 200
- [ ] Página muestra "Ludivo" y el resultado de `/api/auth/health`

**Commit:** `day 8: frontend (react) scaffold + health check via gateway`

#### DÍA 9 — Traefik routing completo
**Plan:** completar `routes.yml`; WebSocket para `/game`; CORS; `middlewares.yml`.

**DoD:**
- [ ] `/api/{auth,sessions,game,profile,results}/health` vía :8080 → 200
- [ ] Ruta WebSocket configurada

**Commit:** `day 9: complete traefik routing for all services`

#### DÍA 10 — Makefile + README + verificación end-to-end
**Plan:** `Makefile` (`up`, `down`, `logs`, `health`, `proto`, `test`, `clean`, `ps`); README quick-start; `make clean && make up && make health`; Jaeger ≥6 trazas; tag.

**DoD:**
- [ ] `make clean && make up && make health` → todos 200
- [ ] Jaeger ≥6 trazas (una por servicio)
- [ ] README quick-start funciona desde cero
- [ ] `git tag v0.0.1-fase0`

**Commit:** `day 10: makefile + readme + end-to-end verification`

---

### FASE 1 — Núcleo Funcional (Días 11-25) — incluye AVANCE

**Objetivo:** auth completo + question con IA + game con SandboxModule + WebSocket + frontend mínimo. Demo funcional al final = AVANCE.

| Día | Tema | DoD clave |
|---|---|---|
| 11 | auth: entidades + migraciones (`users`, `refresh_tokens`, `guest_identities`) | `\dt` en auth_db muestra las 3 tablas |
| 12 | auth: register + login + JWT (access 15 min, refresh 7 días), refresh, logout, me | Registro/login por curl, tests verdes |
| 13 | auth: guest + gRPC `ValidateToken` | guestToken emitido, grpcurl OK, scope incorrecto rechazado |
| 14 | question: sesiones + IA (cola `ai.generate`, worker OpenAI, publish → joinCode, PATCH pregunta) | 5 preguntas PENDING, publish da joinCode, fallback si OpenAI falla |
| 15 | question: gRPC `GetQuestions` + worker con retry + DLQ | DLQ existe, gRPC OK |
| 16 | game: interfaz GameModule + Registry + SandboxModule + FakeGameModule | `go test ./internal/modules/sandbox/...` verde, coins en [5,100] |
| 17 | game: join + lobby REST + clientes gRPC (auth, profile) | student/guest se unen, preview, lobby |
| 18 | game: WebSocket + Redis adapter + eventos de lobby | 2 pestañas en tiempo real, <500ms |
| 19 | game: ciclo de preguntas (20s) + respuestas + ranking | +10 pts por acierto, ranking en vivo |
| 20 | game: select-game + podio + publicar `game.finished` | evento en RabbitMQ, podio top 3 |
| 21 | frontend: auth + join | login, guest → lobby, student pre-rellenado |
| 22 | frontend: lobby + WS | 2 navegadores se ven, <500ms |
| 23 | frontend: SandboxRenderer + ranking | timer, feedback, ranking en vivo |
| 24 | frontend: podio | top 3 con medallas, botón "Regístrate" para guest |
| 25 | AVANCE: integración + demo grabada | E2E OK, video, traza Jaeger, `git tag v0.1.0-avance` |

---

### FASE 2 — Ecosistema Completo (Días 26-35)

| Día | Tema | DoD clave |
|---|---|---|
| 26 | profile: schema + `GET/PATCH /me`, avatar | perfil al registrarse, cambios persisten |
| 27 | profile: cosméticos + monedas | guest solo STARTER, student desbloquea premium |
| 28 | results: schema + consumer `game.finished` + historial | reporte guardado, historial visible |
| 29 | profile: consumer `game.finished` + gRPC `AwardCoins` | monedas acreditadas, idempotente |
| 30 | migración guest → student (atómica) | monedas persistidas, rollback probado |
| 31 | game: votación (start-vote, vote, upsert) | cambio de voto reemplaza |
| 32 | game: tiebreaker determinista + override docente | broadcast `vote.finished` |
| 33 | frontend: votación | tally en vivo, override visible |
| 34 | frontend: avatar editor + migración | migración en UI, historial |
| 35 | integración Fase 2 | traza Go → Java → Node → C#, `git tag v0.2.0-ecosistema` |

---

### FASE 3 — Experiencia y Producción (Días 36-50)
36 responsive · 37 dashboard docente · 38 perfil estudiante · 39 circuit breaker IA (Python) · 40 circuit breakers gRPC (Go, Java, C#, Node) · 41 DLQ + retry en todos · 42 Redis modo degradado · 43 OTel end-to-end · 44 Grafana "Ludivo Overview" · 45 alertas Prometheus (p95, error rate) · 46 rate limit + sanitización + helmet · 47 tests de seguridad · 48 UX · 49 demo resiliencia · 50 `v0.3.0-produccion`

### FASE 4 — Calidad y Entrega (Días 51-70)
51-53 tests unitarios ≥60% · 54-56 tests integración (REST + WS + gRPC) · 57-58 E2E Playwright (docente, student, guest→migración) · 59 k6 30 concurrentes 5 min · 60 reporte k6 · 61 ADRs (7) · 62 game-modules.md · 63 middleware.md · 64 README + Swagger · 65 Postman · 66 video final · 67 presentación · 68 ensayo x3 · 69 verificación final · 70 `v1.0.0` + Release

---

## 6. Checkpoints críticos

| Día | Checkpoint | Decisión |
|---|---|---|
| 10 | Fin de Fase 0 | ¿Bases funcionan? Si no → no avanzar |
| 25 | AVANCE | ¿Demo funcional? Si no → recortar votación/migración |
| 35 | Fin de Fase 2 | ¿Guest→Student funciona? Si no → simplificar |
| 50 | Fin de Fase 3 | ¿Resiliencia demostrable? Si no → documentar lo que haya |
| 70 | Entrega final | ¿Todo verde? Si no → video backup |

## 7. Reglas de recorte si hay retraso

| Si al día X vas retrasado por... | Recortar... |
|---|---|
| >2 días al día 15 | Votación → solo `TEACHER_CHOICE` |
| >3 días al día 25 | Migración guest→student → solo botón "regístrate" |
| >5 días al día 35 | C# → Node.js (results-service en NestJS) |
| >7 días al día 50 | Circuit breakers → solo en IA y auth |
| >10 días al día 60 | k6 → solo 10 concurrentes en vez de 30 |

## 8. Verificación diaria

```bash
docker compose build --no-cache
docker compose up -d
make health
make test
# Jaeger: http://localhost:16686 → buscar el servicio modificado
```
Si todo pasa → commit y avanzar. Si algo falla → arreglar antes de avanzar.
