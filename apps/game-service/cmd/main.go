package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/api"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/clients"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/game"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules/sandbox"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/mq"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/store"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/telemetry"
	"github.com/gofiber/contrib/otelfiber/v2"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/adaptor"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/redis/go-redis/extra/redisotel/v9"
	"github.com/redis/go-redis/v9"
)

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

var redisUp = promauto.NewGauge(prometheus.GaugeOpts{Name: "game_redis_up", Help: "1 si Redis responde al ping de /health"})

func newApp(svc *game.Service) *fiber.App {
	app := fiber.New(fiber.Config{DisableStartupMessage: true})
	app.Use(otelfiber.Middleware())
	app.Get("/health", func(c *fiber.Ctx) error {
		// 200 también en degradado: el contenedor sigue vivo y Traefik le enruta; el estado lo dice el body.
		ctx, cancel := context.WithTimeout(c.UserContext(), 300*time.Millisecond)
		defer cancel()
		body := fiber.Map{"status": "ok", "service": env("OTEL_SERVICE_NAME", "game-service"), "redis": "up"}
		if err := svc.Store.Ping(ctx); err != nil {
			body["status"], body["redis"] = "degraded", "down"
			redisUp.Set(0)
		} else {
			redisUp.Set(1)
		}
		return c.JSON(body)
	})
	app.Get("/metrics", adaptor.HTTPHandler(promhttp.Handler()))
	api.Register(app, svc)
	api.RegisterWS(app, svc)
	return app
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	shutdown, err := telemetry.Setup(ctx)
	if err != nil {
		log.Fatalf("otel: %v", err)
	}
	defer shutdown(context.Background())

	redisOpts, err := redis.ParseURL(env("REDIS_URL", "redis://localhost:6379"))
	if err != nil {
		log.Fatalf("REDIS_URL: %v", err)
	}
	// Timeouts cortos: con Redis caído las peticiones fallan en <1 s (503) en vez de colgarse.
	redisOpts.DialTimeout, redisOpts.ReadTimeout, redisOpts.WriteTimeout = time.Second, 500*time.Millisecond, 500*time.Millisecond
	rdb := redis.NewClient(redisOpts)
	defer rdb.Close()
	if err := redisotel.InstrumentTracing(rdb); err != nil {
		log.Fatalf("redisotel: %v", err)
	}

	grpcClients, err := clients.Dial(env("AUTH_GRPC_URL", "auth-service:50051"),
		env("QUESTION_GRPC_URL", "question-service:50052"), env("PROFILE_GRPC_URL", "profile-service:50055"))
	if err != nil {
		log.Fatalf("grpc: %v", err)
	}
	defer grpcClients.Close()

	publisher := mq.NewPublisher(env("RABBITMQ_URL", "amqp://guest:guest@localhost:5672"))
	defer publisher.Close()

	registry, err := modules.NewRegistry(sandbox.New())
	if err != nil {
		log.Fatal(err)
	}
	svc := &game.Service{Auth: grpcClients, Questions: grpcClients, Profiles: grpcClients,
		Store: store.New(rdb), Registry: registry, Hub: game.NewHub(rdb), MQ: publisher, BetweenQuestions: 3 * time.Second}

	go func() { // reenvía el outbox de game.finished cuando RabbitMQ vuelve
		for t := time.NewTicker(10 * time.Second); ; <-t.C {
			if ctx.Err() != nil {
				return
			}
			if n, err := svc.FlushOutbox(ctx); n > 0 || err != nil {
				log.Printf("outbox: %d reenviados, err=%v", n, err)
			}
		}
	}()

	app := newApp(svc)
	go func() {
		<-ctx.Done()
		_ = app.Shutdown()
	}()

	port := env("PORT", "3003")
	log.Printf("game-service escuchando en :%s (juegos: %v)", port, registry.Types())
	if err := app.Listen(":" + port); err != nil {
		log.Fatal(err)
	}
}
