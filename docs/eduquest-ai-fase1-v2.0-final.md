# 📘 EduQuest AI — Opción C: Documento Consolidado v2.0 FINAL

> **Ruta elegida:** Monolingual NestJS + React en Fase 1, con middleware sofisticado desde el día 1 (gRPC + RabbitMQ + Redis + Traefik + OpenTelemetry). Polyglot diferido a Fase 2 como experimento comparativo.
> **Objetivo inmediato:** Presentar un avance funcional en **2 semanas**.
> **Objetivo Fase 1 completa:** 8 semanas (avance + resto).

---

## 📋 TABLA DE CONTENIDO

1. Decisiones confirmadas
2. Stack final (monolingual + middleware)
3. Arquitectura
4. Estructura del repositorio
5. Contratos `.proto` (gRPC interno)
6. `docker-compose.yml`
7. Plan de 2 semanas (para el avance)
8. Plan de 8 semanas (Fase 1 completa)
9. Qué mostrar en el avance
10. Guion de presentación (5 min)
11. Fase 2 — Experimento Polyglot (roadmap futuro)
12. Prompt de arranque para Claude Code
13. Checklist día 1

---

## 1. ✅ Decisiones confirmadas

| # | Decisión | Valor |
|---|---|---|
| 1 | Arquitectura | Microservicios monolinguales + middleware sofisticado |
| 2 | Lenguaje backend | **TypeScript + NestJS 10** |
| 3 | Frontend | **React 18 + TypeScript + Vite** |
| 4 | Middleware síncrono | **gRPC + protobuf** (contract-first) |
| 5 | Middleware asíncrono | **RabbitMQ 3.13** |
| 6 | Estado + Pub/Sub | **Redis 7** |
| 7 | Gateway | **Traefik v3** |
| 8 | Observabilidad | **OpenTelemetry + Jaeger + Prometheus + Grafana** |
| 9 | BD | **PostgreSQL 16** (esquemas separados) |
| 10 | Polyglot | **Diferido a Fase 2** (migrar `results-service` a C# o Go para experimento) |

---

## 2. 🎯 Stack final

| Servicio | Framework | Puerto | BD | Middleware |
|---|---|---|---|---|
| **api-gateway** | Traefik v3 | 8080 | — | Enruta REST + WS |
| **auth-service** | NestJS + Spring Security-like | 3001 | `auth_db` | gRPC server (`ValidateToken`, `GetUser`) |
| **question-service** | NestJS + OpenAI SDK | 3002 | `question_db` | gRPC server (`GetQuestions`) + RabbitMQ (produce `ai.generate`) |
| **game-service** | NestJS + Socket.io | 3003 | `game_db` + Redis | gRPC client (auth, profile, results) + RabbitMQ (produce `game.finished`) |
| **profile-service** | NestJS | 3005 | `profile_db` | gRPC server (`GetProfile`, `AwardCoins`) + RabbitMQ (consume `game.finished` → coins) |
| **results-service** | NestJS | 3004 | `results_db` | gRPC server (`SaveReport`) + RabbitMQ (consume `game.finished`) |
| **frontend** | React 18 + Vite | 5173 | — | REST + WS (client) |

### 2.1 Librerías clave (backend)

| Librería | Uso |
|---|---|
| `@nestjs/microservices` + `grpc-js` | gRPC server/client |
| `@nestjs/jwt` + `passport-jwt` | Auth |
| `bcrypt` | Hash de contraseñas |
| `@nestjs/throttler` | Rate limiting |
| `class-validator` + `class-transformer` | Validación DTOs |
| `@nestjs/swagger` | OpenAPI 3.0 |
| `@socket.io/redis-adapter` | Escalado WS |
| `@golevelup/nestjs-rabbitmq` | RabbitMQ con retry + DLQ |
| `ioredis` | Redis |
| `@opentelemetry/sdk-node` + exporters | Trazas |
| `prom-client` + `@willsoto/nestjs-prometheus` | Métricas |
| `opossum` | Circuit breaker |
| `pino` + `nestjs-pino` | Logs JSON |
| `prisma` | ORM |
| `zod` | Validación de respuestas IA |

### 2.2 Librerías clave (frontend)

| Librería | Uso |
|---|---|
| `react` + `react-dom` | UI |
| `vite` | Bundler |
| `react-router-dom` | Routing |
| `zustand` | Estado global |
| `socket.io-client` | WebSocket |
| `axios` | HTTP |
| `react-hook-form` + `zod` | Formularios |
| `tailwindcss` | Estilos |
| `@tanstack/react-query` | Cacheo de datos REST |

---

## 3. 🏗️ Arquitectura

### 3.1 Vista de alto nivel

```
┌──────────────────────────────────────────────┐
│           FRONTEND (React + Vite)            │
│  Docente / Estudiante / Guest                │
│  - LobbyRoom + GameVotePanel + Podium        │
│  - AvatarEditor + GuestRegisterModal         │
└──────────────────┬───────────────────────────┘
                   │ HTTPS + WSS
┌──────────────────▼───────────────────────────┐
│         TRAEFIK v3 (API Gateway)             │
│  - Routing REST → servicios                  │
│  - Routing WS  → game-service                │
│  - Rate limiting global                      │
└──┬─────┬──────┬──────┬───────┬───────────────┘
   │     │      │      │       │
   │  gRPC (interno)   │       │
   ▼     ▼      ▼      ▼       ▼
┌────┐┌─────┐┌─────┐┌──────┐┌──────┐
│Auth││Quest││Game ││Profile││Results│
│Svc ││Svc  ││Svc  ││Svc   ││Svc  │
└─┬──┘└──┬──┘└──┬──┘└──┬───┘└──┬───┘
  │      │      │      │       │
  └──────┴──────┴──────┴───────┘
                │
    ┌───────────┼────────────┬─────────────┐
    │           │            │             │
┌───▼───┐  ┌────▼────┐  ┌───▼────┐   ┌───▼────┐
│ PG 16 │  │ Redis 7 │  │RabbitMQ│   │ Jaeger │
│(5 BDs)│  │(estado) │  │(eventos)│  │(trazas)│
└───────┘  └─────────┘  └────────┘   └────────┘
```

### 3.2 Flujo de comunicación

| Caso | Protocolo | Ejemplo |
|---|---|---|
| Cliente → Backend | REST (HTTP/2 con Traefik) | Login, crear sesión, unirse |
| Cliente ↔ game-service | WebSocket (Socket.io) | Lobby, votación, respuestas, podio |
| gateway → auth | gRPC | Validar JWT por request |
| game → auth | gRPC | Validar token al conectar WS |
| game → profile | gRPC | Obtener perfil al unirse |
| game → results | gRPC | Guardar reporte al terminar |
| game → (broadcast) | RabbitMQ `game.finished` | Results y profile consumen |
| question → (worker) | RabbitMQ `ai.generate` | Generación IA asíncrona |
| game ↔ Redis | Redis Pub/Sub | Broadcast WS entre instancias |
| Todos → Jaeger | OTLP gRPC | Trazas distribuidas |

### 3.3 Principios SOLID

| Principio | Aplicación |
|---|---|
| **S**RP | Cada servicio y `GameModule` con una responsabilidad. |
| **O**CP | Añadir juego = añadir `GameModule` sin tocar orquestador. |
| **L**SP | Cualquier `GameModule` es sustituible. |
| **I**SP | Interfaces pequeñas (`GameModule`, `AIProvider`, `QuestionStrategy`). |
| **D**IP | DI contra interfaces (NestJS DI nativo). |

### 3.4 Patrones de diseño

| Patrón | Dónde |
|---|---|
| **Strategy** | `QuestionStrategy` (MC/TF), `AIProvider` |
| **Registry** | `GameModuleRegistry` |
| **Factory** | `QuestionFactory` |
| **Repository** | Prisma por entidad |
| **Observer / Pub-Sub** | RabbitMQ + Socket.io + Redis Pub/Sub |
| **Circuit Breaker** | `opossum` sobre IA y llamadas gRPC |
| **Adapter** | `AIProvider` (OpenAI / Anthropic / Fake) |
| **DTO** | Todos los contratos REST/WS/gRPC |
| **Guard / Middleware** | Auth, roles, rate limit |

---

## 4. 🗂️ Estructura del repositorio

```
eduquest-ai/
├── apps/
│   ├── api-gateway/
│   │   ├── traefik.yml
│   │   ├── dynamic/
│   │   │   ├── routes.yml
│   │   │   └── middlewares.yml
│   │   └── Dockerfile
│   │
│   ├── auth-service/
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── auth/
│   │   │   │   ├── auth.controller.ts
│   │   │   │   ├── auth.service.ts
│   │   │   │   ├── auth.module.ts
│   │   │   │   └── dto/
│   │   │   ├── guest/
│   │   │   ├── users/
│   │   │   ├── jwt/
│   │   │   ├── grpc/
│   │   │   │   ├── auth.grpc.controller.ts
│   │   │   │   └── auth.grpc.module.ts
│   │   │   ├── common/
│   │   │   │   ├── guards/
│   │   │   │   ├── interceptors/
│   │   │   │   └── filters/
│   │   │   └── telemetry/
│   │   ├── prisma/schema.prisma
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   ├── question-service/
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── sessions/
│   │   │   ├── questions/
│   │   │   ├── ai/
│   │   │   │   ├── ai.provider.ts
│   │   │   │   ├── openai.provider.ts
│   │   │   │   └── fallback.provider.ts
│   │   │   ├── grpc/
│   │   │   ├── rabbitmq/
│   │   │   │   ├── consumer.ts
│   │   │   │   └── producer.ts
│   │   │   └── telemetry/
│   │   ├── prisma/schema.prisma
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   ├── game-service/
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── game-module/
│   │   │   │   ├── game-module.interface.ts
│   │   │   │   ├── game-module.registry.ts
│   │   │   │   ├── game-module.decorator.ts
│   │   │   │   └── game-module.factory.ts
│   │   │   ├── modules/
│   │   │   │   ├── sandbox/
│   │   │   │   │   ├── sandbox.module.ts
│   │   │   │   │   └── sandbox.module.spec.ts
│   │   │   │   ├── fishing/
│   │   │   │   ├── trust-no-one/
│   │   │   │   └── jump/
│   │   │   ├── session/
│   │   │   ├── lobby/
│   │   │   ├── vote/
│   │   │   ├── podium/
│   │   │   ├── ws/
│   │   │   │   ├── game.gateway.ts
│   │   │   │   ├── redis-adapter.ts
│   │   │   │   └── ws-auth.middleware.ts
│   │   │   ├── grpc-clients/
│   │   │   │   ├── auth.client.ts
│   │   │   │   ├── profile.client.ts
│   │   │   │   └── results.client.ts
│   │   │   ├── grpc/
│   │   │   ├── rabbitmq/
│   │   │   ├── redis/
│   │   │   └── telemetry/
│   │   ├── prisma/schema.prisma
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   ├── profile-service/
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── profiles/
│   │   │   ├── cosmetics/
│   │   │   ├── coins/
│   │   │   ├── migration/
│   │   │   ├── grpc/
│   │   │   ├── rabbitmq/
│   │   │   └── telemetry/
│   │   ├── prisma/schema.prisma
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   ├── results-service/
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── reports/
│   │   │   ├── history/
│   │   │   ├── grpc/
│   │   │   ├── rabbitmq/
│   │   │   └── telemetry/
│   │   ├── prisma/schema.prisma
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   └── frontend/
│       ├── src/
│       │   ├── main.tsx
│       │   ├── App.tsx
│       │   ├── auth/
│       │   ├── join/
│       │   │   ├── GuestJoinForm.tsx
│       │   │   ├── StudentJoinForm.tsx
│       │   │   └── NameConflictModal.tsx
│       │   ├── avatar/
│       │   │   ├── AvatarEditor.tsx
│       │   │   └── AvatarRenderer.tsx
│       │   ├── session/
│       │   │   ├── LobbyRoom.tsx
│       │   │   ├── GameSelectorTeacher.tsx
│       │   │   ├── GameVotePanel.tsx
│       │   │   └── podium/
│       │   │       ├── PodiumScreen.tsx
│       │   │       └── PodiumParticles.tsx
│       │   ├── games/
│       │   │   ├── GameRenderer.tsx
│       │   │   └── sandbox/
│       │   ├── guest/
│       │   └── shared/
│       ├── package.json
│       └── Dockerfile
│
├── proto/                          # ⭐ Contratos gRPC compartidos
│   ├── buf.yaml
│   ├── buf.gen.yaml
│   ├── common/v1/common.proto
│   ├── auth/v1/auth.proto
│   ├── question/v1/question.proto
│   ├── game/v1/game.proto
│   ├── profile/v1/profile.proto
│   └── results/v1/results.proto
│
├── packages/
│   ├── shared-types/               # Tipos TS compartidos
│   │   ├── src/
│   │   └── package.json
│   └── shared-config/
│       ├── eslint/
│       └── tsconfig/
│
├── infra/
│   ├── traefik/                    # (montado en apps/api-gateway)
│   ├── postgres/init.sql
│   ├── rabbitmq/definitions.json
│   ├── redis/redis.conf
│   ├── prometheus/prometheus.yml
│   └── grafana/dashboards/
│
├── docs/
│   ├── adr/
│   │   ├── ADR-001-monorepo.md
│   │   ├── ADR-002-websocket.md
│   │   ├── ADR-003-ai-provider.md
│   │   ├── ADR-004-circuit-breaker.md
│   │   ├── ADR-005-game-module-contract.md
│   │   ├── ADR-006-grpc-internal.md
│   │   └── ADR-007-monolingual-first.md
│   ├── architecture/
│   │   ├── c4-context.md
│   │   ├── c4-containers.md
│   │   ├── game-modules.md
│   │   └── middleware.md
│   └── api/
│
├── docker-compose.yml
├── docker-compose.dev.yml
├── Makefile
├── .env.example
├── .gitignore
├── .tool-versions
├── package.json                    # workspace root
├── pnpm-workspace.yaml
└── README.md
```

---

## 5. 📡 Contratos `.proto` (gRPC interno)

Los `.proto` son los mismos que propuse antes. Se usan con `@nestjs/microservices` (transporte gRPC). Aquí van compactos:

### 5.1 `proto/auth/v1/auth.proto`

```protobuf
syntax = "proto3";
package auth.v1;

message User {
  string id = 1;
  string email = 2;
  string full_name = 3;
  Role role = 4;
}

enum Role {
  ROLE_UNSPECIFIED = 0;
  ROLE_TEACHER = 1;
  ROLE_STUDENT = 2;
  ROLE_GUEST = 3;
}

message ValidateTokenRequest {
  string token = 1;
  string expected_scope = 2;
}

message ValidateTokenResponse {
  bool valid = 1;
  User user = 2;
  string scope = 3;
  string error_code = 4;
  string error_message = 5;
}

message GetUserRequest { string user_id = 1; }
message UserResponse { User user = 1; }

service AuthService {
  rpc ValidateToken(ValidateTokenRequest) returns (ValidateTokenResponse);
  rpc GetUser(GetUserRequest) returns (UserResponse);
}
```

### 5.2 `proto/profile/v1/profile.proto`

```protobuf
syntax = "proto3";
package profile.v1;

message Avatar {
  string color = 1;
  string hat = 2;
  string glasses = 3;
  string accessory = 4;
}

message Profile {
  string id = 1;
  string display_name = 2;
  Avatar avatar = 3;
  int64 coins = 4;
}

message GetProfileRequest { string user_id = 1; }
message ProfileResponse { Profile profile = 1; }

message AwardCoinsRequest {
  string profile_id = 1;
  int64 amount = 2;
  string origin = 3;
  string reference_id = 4;
}
message AwardCoinsResponse { int64 new_balance = 1; }

service ProfileService {
  rpc GetProfile(GetProfileRequest) returns (ProfileResponse);
  rpc AwardCoins(AwardCoinsRequest) returns (AwardCoinsResponse);
}
```

### 5.3 `proto/results/v1/results.proto`

```protobuf
syntax = "proto3";
package results.v1;

message PlayerReport {
  string player_id = 1;
  string display_name_used = 2;
  int32 score = 3;
  double accuracy = 4;
  int32 coins_awarded = 5;
  bool coins_persisted = 6;
  string game_specific_stats_json = 7;
}

message SaveReportRequest {
  string session_id = 1;
  string teacher_id = 2;
  string game_type = 3;
  string selection_summary_json = 4;
  string summary_json = 5;
  repeated PlayerReport player_reports = 6;
}
message SaveReportResponse { string report_id = 1; }

service ResultsService {
  rpc SaveReport(SaveReportRequest) returns (SaveReportResponse);
}
```

> Los `.proto` de `question` y `game` se mantienen como en el mensaje anterior. Todos se compilan con `buf generate` a TypeScript (`ts-proto` plugin) para usar en NestJS.

### 5.4 `proto/buf.gen.yaml`

```yaml
version: v2
plugins:
  - local: protoc-gen-ts_proto
    out: apps/auth-service/src/generated
    opt:
      - nestJs=true
      - esModuleInterop=true
      - outputServices=grpc-js
      - useOptionals=messages
      - snakeToCamel=true
    include_imports: true
```

Repetir bloque por cada servicio que necesite stubs (o generar a un solo `packages/shared-grpc` y reusar).

---

## 6. 🐳 `docker-compose.yml`

```yaml
version: '3.9'

services:
  # ───── Middleware ─────
  traefik:
    image: traefik:v3.1
    ports:
      - "8080:80"
      - "8081:8080"   # dashboard
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - ./apps/api-gateway/traefik.yml:/etc/traefik/traefik.yml:ro
      - ./apps/api-gateway/dynamic:/etc/traefik/dynamic:ro
    networks: [eduquest]

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: eduquest
      POSTGRES_PASSWORD: eduquest
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./infra/postgres/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
    networks: [eduquest]

  redis:
    image: redis:7-alpine
    command: redis-server --appendonly yes
    volumes:
      - redisdata:/data
    networks: [eduquest]

  rabbitmq:
    image: rabbitmq:3.13-management-alpine
    environment:
      RABBITMQ_DEFAULT_USER: eduquest
      RABBITMQ_DEFAULT_PASS: eduquest
    ports:
      - "15672:15672"
    volumes:
      - ./infra/rabbitmq/definitions.json:/etc/rabbitmq/definitions.json:ro
      - rabbitmqdata:/var/lib/rabbitmq
    networks: [eduquest]

  jaeger:
    image: jaegertracing/all-in-one:1.60
    ports:
      - "16686:16686"
      - "4317:4317"
    environment:
      COLLECTOR_OTLP_ENABLED: "true"
    networks: [eduquest]

  prometheus:
    image: prom/prometheus:v2.54.0
    volumes:
      - ./infra/prometheus/prometheus.yml:/etc/prometheus/prometheus.yml:ro
    ports:
      - "9090:9090"
    networks: [eduquest]

  grafana:
    image: grafana/grafana:11.2.0
    ports:
      - "3000:3000"
    environment:
      GF_AUTH_ANONYMOUS_ENABLED: "true"
      GF_AUTH_ANONYMOUS_ORG_ROLE: Admin
    networks: [eduquest]

  # ───── Servicios ─────
  auth-service:
    build: ./apps/auth-service
    environment:
      DATABASE_URL: postgresql://eduquest:eduquest@postgres:5432/auth_db
      JWT_SECRET: ${JWT_SECRET}
      JWT_REFRESH_SECRET: ${JWT_REFRESH_SECRET}
      GRPC_PORT: 50051
      OTEL_EXPORTER_OTLP_ENDPOINT: http://jaeger:4317
      OTEL_SERVICE_NAME: auth-service
    depends_on: [postgres]
    networks: [eduquest]

  question-service:
    build: ./apps/question-service
    environment:
      DATABASE_URL: postgresql://eduquest:eduquest@postgres:5432/question_db
      RABBITMQ_URL: amqp://eduquest:eduquest@rabbitmq:5672
      OPENAI_API_KEY: ${OPENAI_API_KEY}
      GRPC_PORT: 50052
      OTEL_EXPORTER_OTLP_ENDPOINT: http://jaeger:4317
      OTEL_SERVICE_NAME: question-service
    depends_on: [postgres, rabbitmq]
    networks: [eduquest]

  game-service:
    build: ./apps/game-service
    environment:
      DATABASE_URL: postgresql://eduquest:eduquest@postgres:5432/game_db
      REDIS_URL: redis://redis:6379
      RABBITMQ_URL: amqp://eduquest:eduquest@rabbitmq:5672
      AUTH_GRPC_URL: auth-service:50051
      PROFILE_GRPC_URL: profile-service:50055
      RESULTS_GRPC_URL: results-service:50056
      JWT_SECRET: ${JWT_SECRET}
      OTEL_EXPORTER_OTLP_ENDPOINT: http://jaeger:4317
      OTEL_SERVICE_NAME: game-service
    ports:
      - "3003:3003"
    depends_on: [postgres, redis, rabbitmq, auth-service]
    networks: [eduquest]

  profile-service:
    build: ./apps/profile-service
    environment:
      DATABASE_URL: postgresql://eduquest:eduquest@postgres:5432/profile_db
      RABBITMQ_URL: amqp://eduquest:eduquest@rabbitmq:5672
      GRPC_PORT: 50055
      OTEL_EXPORTER_OTLP_ENDPOINT: http://jaeger:4317
      OTEL_SERVICE_NAME: profile-service
    depends_on: [postgres, rabbitmq]
    networks: [eduquest]

  results-service:
    build: ./apps/results-service
    environment:
      DATABASE_URL: postgresql://eduquest:eduquest@postgres:5432/results_db
      RABBITMQ_URL: amqp://eduquest:eduquest@rabbitmq:5672
      GRPC_PORT: 50056
      OTEL_EXPORTER_OTLP_ENDPOINT: http://jaeger:4317
      OTEL_SERVICE_NAME: results-service
    depends_on: [postgres, rabbitmq]
    networks: [eduquest]

  frontend:
    build: ./apps/frontend
    environment:
      VITE_API_URL: http://localhost:8080/api
      VITE_WS_URL: ws://localhost:8080/game
    ports:
      - "5173:5173"
    networks: [eduquest]

networks:
  eduquest:
    driver: bridge

volumes:
  pgdata:
  redisdata:
  rabbitmqdata:
```

### 6.1 `.env.example`

```env
# JWT
JWT_SECRET=change_me_at_least_32_chars_long
JWT_REFRESH_SECRET=change_me_too_at_least_32_chars

# IA
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini

# Email (opcional, para futuras notificaciones)
SMTP_URL=
```

---

## 7. ⏱️ Plan de 2 semanas (para el avance)

> **Objetivo:** Demo funcional end-to-end con `SandboxModule`, lobby en vivo, podio, gRPC, RabbitMQ y Jaeger.

| Día | Entregable |
|---|---|
| **1** | Monorepo + `docker-compose up` + todos los servicios con `/health` verde + Traefik configurado. |
| **2** | `proto/` + `buf generate` + gRPC entre `game-service` → `auth-service` funcionando (con traza en Jaeger). |
| **3** | `auth-service`: `POST /register`, `POST /login`, `POST /guest`, `GET /me`. JWT + bcrypt. |
| **4** | `question-service`: `POST /sessions`, `POST /:id/generate` (IA + fallback), `PATCH` preguntas, `POST /publish`. |
| **5** | `game-service`: `GameModuleRegistry` + `SandboxModule` + `POST /join`, `POST /join-guest`, `GET /lobby`. |
| **6** | WebSocket: `player.join`, `game.state`, `lobby.player.joined`. Redis adapter. |
| **7** | Ciclo de preguntas: `question.new`, `player.answer`, `answer.result`, `ranking.updated`. |
| **8** | `POST /sessions/:id/select-game` (modo `TEACHER_CHOICE`) + `podio` + `computeCoinsAwarded` + RabbitMQ `game.finished`. |
| **9** | `results-service`: consumir `game.finished` → guardar reporte. `POST /podium` devuelve top3. |
| **10** | Frontend docente: login → crear sesión → validar → publicar → lobby. |
| **11** | Frontend estudiante: join-guest → avatar editor → lobby → jugar → podio. |
| **12** | OpenTelemetry end-to-end + Jaeger traza visible + Prometheus + Grafana dashboard básico. |
| **13** | Pulir demo + grabar video backup + ensayo presentación. |
| **14** | Buffer / fixes. |

### 7.1 Si algo se atrasa (plan de recorte)

| Si se atrasa en... | Cortar... |
|---|---|
| Día 5-7 | Votación (solo `TEACHER_CHOICE`) |
| Día 8-9 | Podio: mostrar solo ranking final |
| Día 10-11 | Migración guest→student (solo mostrar botón "regístrate") |
| Día 12 | Grafana (Jaeger es suficiente) |

**Nunca cortar:** WebSocket en vivo, lobby, sandbox, Jaeger traza. Son los puntos clave del avance.

---

## 8. 📅 Plan de 8 semanas (Fase 1 completa)

> Del día 15 en adelante, se completa todo lo que el documento v1.0 FINAL define.

| Semana | Actividad |
|---|---|
| **1-2** | Avance (ver §7). |
| **3** | Completar `auth-service`: refresh, logout, migración guest→student. `profile-service`: cosméticos, monedas, avatar PATCH. |
| **4** | Votación (`VOTE` mode): `start-vote`, `vote`, tally, tiebreaker, override docente. |
| **5** | Frontend completo: `GameVotePanel`, `PodiumScreen` con medallas, `AvatarEditor` con cosméticos. |
| **6** | Circuit breaker (IA + gRPC), retry exponencial, DLQ en RabbitMQ, modo degradado Redis. |
| **7** | Tests: unit (Sandbox, registry, votación, validación), integración (REST + WS + gRPC), e2e Playwright. `FakeGameModule`. |
| **8** | k6 (30 concurrentes, 5 min), documentación (ADRs + `game-modules.md`), video demo, presentación final. |

---

## 9. 🎬 Qué mostrar en el avance

### 9.1 Lo que se ve en pantalla

**Pantalla 1 — Docente:**
- Login → crear sesión con tema "Revolución Francesa", 5 preguntas, dificultad media.
- Ver las 5 preguntas generadas por IA (con campo de edición).
- Aprobar todas → click "Publicar" → ver `joinCode: A3F9K2`.

**Pantalla 2 — Estudiante (guest):**
- Entrar a `http://localhost:5173` → botón "Unirme con código".
- Ingresar `A3F9K2` → nombre "AnaPro" → elegir avatar → entrar.
- Ver la sala con su avatar.

**Pantalla 3 — Lobby en vivo (2 pestañas abiertas):**
- Ana se une → aparece en la pestaña de Betty.
- Betty se une → aparece en la pestaña de Ana.
- Ambos avatares visibles con nombres.
- "El docente está eligiendo el juego..."

**Pantalla 4 — Juego (Sandbox):**
- Docente click "Iniciar Sandbox".
- Pregunta 1 con temporizador de 20 s.
- Ana responde correcto → +10 pts en su tarjeta.
- Betty responde incorrecto → 0 pts.
- Ranking en vivo actualizándose.

**Pantalla 5 — Podio:**
- 🥇 AnaPro (50 pts) → +5 monedas
- 🥈 Betty (30 pts) → +3 monedas
- Modal: "Ganaste 5 monedas. **Regístrate para guardarlas**".

### 9.2 Lo que se muestra por debajo (diapositivas)

**Diapositiva técnica 1 — Jaeger:**
- Traza de un `join` end-to-end: `Traefik → game-service → auth-service (gRPC) → PostgreSQL → respuesta`.
- Tiempos por span visibles.

**Diapositiva técnica 2 — RabbitMQ Management:**
- Cola `game.finished` con 1 mensaje consumido.
- Cola `ai.generate` con 1 mensaje consumido.
- DLQ visible (vacía, pero configurada).

**Diapositiva técnica 3 — Redis:**
- `game_session:abc-123:players` con el JSON de Ana y Betty.

**Diapositiva técnica 4 — Swagger:**
- `/api/docs` de auth-service y game-service.

**Diapositiva técnica 5 — `.proto`:**
- Mostrar `auth.proto` y decir: *"Estos contratos generan los stubs gRPC. Cuando en Fase 2 añadamos un servicio en Go, consumirá exactamente los mismos `.proto` sin tocar el resto."*

**Diapositiva técnica 6 — `SandboxModule` (código):**
- Mostrar la interfaz `GameModule` y decir: *"Fase 2 añade `FishingModule`, `TrustNoOneModule` y `JumpModule` implementando esta interfaz. El orquestador no cambia."*

---

## 10. 🗣️ Guion de presentación (5 minutos)

### Diapositiva 1 — Título (0:00–0:15)
> "EduQuest AI — Plataforma distribuida de gamificación educativa con IA. Fase 1: avance funcional."

### Diapositiva 2 — Problema (0:15–0:45)
> "Los docentes invierten 2-3 horas semanales creando preguntas. Las plataformas de gamificación (Kahoot, Gimkit) ofrecen quizzes planos, sin generación automática y con un solo modo de juego. EduQuest AI resuelve ambos: la IA genera el banco de preguntas, el docente lo valida, y los estudiantes juegan en modo multijugador con avatares y progresión."

### Diapositiva 3 — Solución + Demo teaster (0:45–1:15)
> "Flujo: docente crea sesión → IA genera → valida → publica → estudiantes entran con código → lobby en vivo → juego → podio con monedas."
> *(Mostrar screenshot del lobby o ir directo a la demo si el tiempo lo permite.)*

### Diapositiva 4 — Arquitectura (1:15–2:00)
> "Diseñada como microservicios con **middleware sofisticado desde el día 1**:
> - **Traefik** como API Gateway.
> - **gRPC + protobuf** para comunicación síncrona entre servicios.
> - **RabbitMQ** para eventos asíncronos (`game.finished`, `ai.generate`).
> - **Redis** para estado de sesión y broadcast WebSocket.
> - **OpenTelemetry + Jaeger** para trazas distribuidas.
>
> La decisión de usar TypeScript en todos los servicios en Fase 1 (en lugar de polyglot) prioriza terminar con calidad, pero los contratos `.proto` ya están preparados para añadir servicios en Go o C# en Fase 2."

### Diapositiva 5 — Demo en vivo (2:00–4:00)
> Ejecutar el flujo de §9.1. Si algo falla, tener el video backup listo.

### Diapositiva 6 — Por debajo (4:00–4:30)
> Mostrar: Jaeger traza → RabbitMQ Management → Swagger → `.proto` de `auth`.
> *"Estas piezas hacen que sea realmente un sistema distribuido: comunicación tipada entre servicios, eventos desacoplados, trazabilidad end-to-end y resiliencia configurada."*

### Diapositiva 7 — Roadmap (4:30–5:00)
> "Fase 1 (semanas 3-8): completar votación, migración guest→student, cosméticos, circuit breaker, tests, k6.
> Fase 2: experimento polyglot — migrar `results-service` a C# o Go y medir latencia/throughput con los mismos contratos `.proto`. Esa comparación es el aporte de tesis.
> Fase 3-4: `FishingModule`, `TrustNoOneModule`, `JumpModule` implementando la misma interfaz `GameModule` sin tocar el resto."

### Diapositiva 8 — Cierre (5:00)
> "EduQuest AI demuestra comunicación distribuida (gRPC + RabbitMQ), concurrencia (WebSockets con 30+ jugadores), patrones de diseño (Strategy, Registry, Circuit Breaker), seguridad (JWT por rol, rate limit) y extensibilidad (GameModule). Con una demo funcional y un roadmap claro de tesis."

---

## 11. 🔮 Fase 2 — Experimento Polyglot (roadmap futuro)

> Esta sección es la que da valor de tesis.

### 11.1 Objetivo
Medir el impacto del lenguaje de implementación en un servicio distribuido real.

### 11.2 Plan concreto

**Elegir 1 servicio para migrar:** `results-service` (candidato ideal porque es stateless, recibe por RabbitMQ y expone 1 endpoint gRPC).

**Implementaciones a comparar:**
1. **Node.js (NestJS)** — ya existe en Fase 1.
2. **C# (.NET 8)** — segunda implementación.
3. **Go** — tercera (opcional si el tiempo lo permite).

**Ambas implementaciones consumen el mismo `results.proto` y la misma cola `game.finished`.** Se configuran con feature flag en `docker-compose`:
```env
RESULTS_IMPL=nestjs | dotnet | go
```

### 11.3 Métricas comparativas

| Métrica | Cómo se mide |
|---|---|
| **Latencia p50/p95/p99** por `SaveReport` | Prometheus histogram por implementación |
| **Throughput** (reportes/segundo) | k6 con ramp-up |
| **Memoria RSS** en reposo y bajo carga | `docker stats` + Grafana |
| **CPU promedio** bajo carga | Prometheus `container_cpu_usage_seconds_total` |
| **Tiempo de cold start** | Tiempo entre `docker run` y `/health` OK |
| **Tamaño de imagen Docker** | `docker images` |
| **Líneas de código** para funcionalidad equivalente | `cloc` |
| **Errores bajo 30 concurrentes** | Logs + contador |

### 11.4 Preguntas de investigación

1. **"¿Cómo varía la latencia p95 de un servicio gRPC entre Node.js, C# y Go bajo carga educativa realista (30 usuarios concurrentes)?"**
2. **"¿Qué trade-offs existen entre lenguajes en términos de líneas de código, memoria y velocidad de desarrollo?"**
3. **"¿Qué tan complejo es integrar un servicio en un lenguaje nuevo manteniendo el contrato `.proto` existente?"** → respuesta esperada: trivial, valida el diseño contract-first.
4. **"¿Cómo varía el consumo de recursos de un mismo servicio entre lenguajes en Docker?"**

### 11.5 Resultado esperado (para la tesis)
Un capítulo con tabla comparativa + gráficos + conclusiones de cuándo elegir cada lenguaje en un sistema distribuido educativo.

### 11.6 Por qué esto es mejor que polyglot desde Fase 1
- Fase 1 completa y probada.
- Experimento controlado (mismo contrato, misma carga, único cambio: lenguaje).
- Metodología clara (baseline Node vs experimento C#/Go).
- Si C#/Go falla, el sistema sigue funcionando con Node.
- **Mucho más defendible en tesis que "metí 5 lenguajes y quedaron 3 a medias".**

---

## 12. 🎯 Prompt de arranque para Claude Code

> **Copia-pega esto en Claude Code (VS Code) al iniciar el proyecto.**

```markdown
# CONTEXTO DEL PROYECTO: EduQuest AI — Fase 1 (Opción C: Monolingual + gRPC)

Eres mi asistente para construir EduQuest AI, una plataforma educativa distribuida de gamificación con IA.

## Stack confirmado
- **Backend**: TypeScript + NestJS 10 en TODOS los microservicios (auth, question, game, profile, results).
- **Frontend**: React 18 + TypeScript + Vite.
- **Middleware OBLIGATORIO desde el día 1**:
  - Traefik v3 (API Gateway)
  - gRPC + protobuf (comunicación síncrona entre servicios, contract-first)
  - RabbitMQ (comunicación asíncrona por eventos)
  - Redis (estado de sesión + pub/sub para WS)
  - OpenTelemetry + Jaeger (trazabilidad)
  - Prometheus + Grafana (métricas)
- **BD**: PostgreSQL 16 (un esquema por servicio).
- **Infra**: Docker + docker-compose.

## Documento de referencia
Tengo el documento `eduquest-ai-fase1-v2.0-final.md` con todas las especificaciones: contratos `.proto`, estructura de repo, modelo de datos, contratos REST/WS, `GameModule` interface, cronograma de 2 semanas (avance) + 8 semanas (completo).

## Tu rol
1. Ayudarme a crear el scaffolding del monorepo.
2. Implementar cada servicio respetando los `.proto` compartidos.
3. Aplicar SOLID, patrones de diseño (Strategy, Registry, Factory, Observer, Circuit Breaker) e idiomático NestJS.
4. Configurar OpenTelemetry desde el primer commit de cada servicio.
5. Escribir tests (Jest unit + Supertest integración) para cada módulo.

## Restricciones
- **No inventes contratos**: usa los `.proto` de `proto/` como fuente de verdad.
- **Todo backend es TypeScript + NestJS**: no cambies de lenguaje.
- **gRPC entre servicios, no REST interno**: la comunicación service-to-service es gRPC.
- **RabbitMQ con confirm channel + DLQ**: no publiques sin confirmación.
- **OpenTelemetry obligatorio** en cada servicio desde el primer commit.
- **Cada commit debe pasar** `docker compose build` + tests del servicio modificado.

## Tarea inicial (Día 1)
Crea el scaffolding completo del monorepo:
1. Estructura de carpetas según §4 del documento.
2. `proto/` con los 5 `.proto` + `buf.yaml` + `buf.gen.yaml`.
3. `.tool-versions` con node 20 + pnpm 9.
4. `docker-compose.yml` de §6 con health checks.
5. `Makefile` con `make proto`, `make up`, `make down`, `make test`.
6. `.env.example` completo.
7. `README.md` raíz con quick-start.
8. Cada `apps/<servicio>/` con `package.json`, `tsconfig.json`, `Dockerfile` multi-stage y un `main.ts` + `app.module.ts` mínimo que exponga `/health` y arranque en su puerto.
9. Configurar OpenTelemetry mínimo en cada servicio (export a Jaeger).

## Regla de oro
Cuando tengas dudas, **pregúntame antes de improvisar**. Prefiero respuestas cortas y correctas que soluciones largas que rompan el contrato. Si algo del documento no está claro, señálalo antes de implementarlo.
```

---

## 13. ✅ Checklist Día 1 (arranque)

### Setup inicial
- [ ] Crear carpeta `eduquest-ai/`
- [ ] `pnpm init` + `pnpm-workspace.yaml`
- [ ] `.tool-versions` con node 20 + pnpm 9
- [ ] Instalar `buf` (`brew install bufbuild/buf/buf` o `npm i -g @bufbuild/buf`)
- [ ] Instalar NestJS CLI: `pnpm add -g @nestjs/cli`
- [ ] Verificar: `node -v` (≥20), `pnpm -v` (≥9), `buf --version` (≥1.40)

### Estructura base
- [ ] Crear `apps/` con los 6 servicios (5 NestJS + 1 Traefik + 1 frontend)
- [ ] Crear `proto/` con `buf.yaml` + `buf.gen.yaml`
- [ ] Crear `infra/` con configs de postgres, redis, rabbitmq, prometheus
- [ ] Crear `packages/shared-types/` + `packages/shared-config/`
- [ ] Crear `docs/adr/` + `docs/architecture/`

### Contratos protobuf
- [ ] Crear los 5 `.proto` (common, auth, question, profile, results)
- [ ] `buf generate` funciona → verificar stubs generados en `apps/*/src/generated/`

### Docker Compose
- [ ] `docker-compose.yml` con todos los servicios
- [ ] `docker compose up traefik postgres redis rabbitmq jaeger prometheus grafana` levanta con health verde
- [ ] Verificar: Traefik dashboard en `http://localhost:8081`, Jaeger UI en `http://localhost:16686`, RabbitMQ UI en `http://localhost:15672`, Grafana en `http://localhost:3000`

### Servicios NestJS
- [ ] `apps/auth-service/` con `package.json`, `tsconfig.json`, `Dockerfile`, `main.ts` (puerto 3001, `/health`)
- [ ] `apps/question-service/` (puerto 3002, `/health`)
- [ ] `apps/game-service/` (puerto 3003, `/health`)
- [ ] `apps/profile-service/` (puerto 3005, `/health`)
- [ ] `apps/results-service/` (puerto 3004, `/health`)
- [ ] Cada uno con `OpenTelemetry` configurado (export a Jaeger)

### Frontend
- [ ] `apps/frontend/` con Vite + React + TS + Tailwind
- [ ] `pnpm dev` levanta en `http://localhost:5173`

### Traefik
- [ ] `apps/api-gateway/traefik.yml` + `dynamic/routes.yml`
- [ ] Rutas:
  - `/api/auth/*` → auth-service
  - `/api/sessions/*` → question-service
  - `/api/game/*` → game-service
  - `/game/*` (WS) → game-service
- [ ] `curl http://localhost:8080/api/auth/health` → responde

### Verificación final
- [ ] `make up` levanta TODO
- [ ] Todos los `/health` responden (via Traefik y directo)
- [ ] Jaeger muestra al menos 1 traza (de cualquier health check)
- [ ] Prometheus scrapea todos los servicios
- [ ] `make test` corre los tests (vacíos inicialmente)
- [ ] Commit inicial con mensaje: `chore: initial polyglot-ready monorepo scaffolding (monolingual NestJS)`

---

## 🎯 Próximo paso

**Con la Opción C confirmada y este documento, tienes todo lo necesario para:**

1. **Enviar la propuesta a Moodle** (usar §1–§4 + §11 como resumen ejecutivo, y el resto como anexo técnico).
2. **Arrancar el código el Día 1** con el prompt de §12 + checklist de §13.
3. **Presentar el avance en 2 semanas** siguiendo §7 + §9 + §10.

Cuando tengas la Semana 1 completada con los health checks en verde y Traefik ruteando, **volvemos a hablar** para atacar el Día 2 (gRPC entre servicios + Jaeger traza end-to-end).

---

**Fin del documento — Opción C v2.0 FINAL.**

> **Recordatorio clave:** la Fase 1 monolingual con middleware sofisticado (gRPC + RabbitMQ + Redis + Traefik + OpenTelemetry) es **más que suficiente** para demostrar Aplicaciones Distribuidas con nota alta. La Fase 2 polyglot (migrar `results-service` a C#/Go) es la que da el "wow" de tesis comparativa, sin el riesgo de no terminar la Fase 1.

¿Arrancamos con el **Día 1** ahora?