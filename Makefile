SHELL := bash
COMPOSE := docker compose -f docker-compose.yml -f docker-compose.dev.yml

.PHONY: proto up down test logs ps

proto: ## Genera stubs (Go, Java, Python, C#, TS) desde proto/
	pnpm install
	pnpm proto

.env:
	cp .env.example .env

up: .env ## Levanta todo (compose base + dev) y espera health
	$(COMPOSE) up -d --build --wait

down:
	$(COMPOSE) down

test:
	pnpm install --frozen-lockfile
	pnpm test

logs:
	$(COMPOSE) logs -f --tail=100

ps:
	$(COMPOSE) ps
