SHELL := bash
COMPOSE := docker compose -f docker-compose.yml -f docker-compose.dev.yml
GATEWAY ?= http://localhost:8080
SERVICES := auth sessions game profile results

.PHONY: proto up down test logs ps health clean

proto: ## Genera stubs (Go, Java, Python, C#, TS) desde proto/
	pnpm install
	pnpm proto

.env:
	cp .env.example .env

up: .env ## Levanta todo (compose base + dev) y espera health
	$(COMPOSE) up -d --build --wait

down:
	$(COMPOSE) down

# Cada Dockerfile corre los tests de su servicio (gradle/pytest/go test/dotnet test/jest):
# si un test falla, el build falla.
test: .env
	$(COMPOSE) build

logs:
	$(COMPOSE) logs -f --tail=100

ps:
	$(COMPOSE) ps

health: ## /health de cada servicio vía gateway; falla si alguno no da 200
	@fail=0; for s in $(SERVICES); do \
	  code=$$(curl -s -o /dev/null -w '%{http_code}' $(GATEWAY)/api/$$s/health); \
	  echo "$$s $$code"; [ "$$code" = 200 ] || fail=1; \
	done; \
	code=$$(curl -s -o /dev/null -w '%{http_code}' http://localhost:5173); echo "frontend $$code"; [ "$$code" = 200 ] || fail=1; \
	exit $$fail

clean: ## Para todo y borra volúmenes (BDs, colas, redis)
	$(COMPOSE) down -v --remove-orphans
