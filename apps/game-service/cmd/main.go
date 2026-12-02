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
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/redis/go-redis/v9"
)

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func newApp(svc *game.Service) *fiber.App {
	app := fiber.New(fiber.Config{DisableStartupMessage: true})
	app.Use(otelfiber.Middleware())
	app.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"status": "ok", "service": env("OTEL_SERVICE_NAME", "game-service")})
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
	rdb := redis.NewClient(redisOpts)
	defer rdb.Close()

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
