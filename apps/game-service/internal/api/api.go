// Package api expone la lógica de game por REST (Fiber) bajo /api/game.
package api

import (
	"errors"
	"log"
	"strings"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/clients"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/game"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/store"
	"github.com/gofiber/fiber/v2"
)

func Register(app *fiber.App, svc *game.Service) {
	g := app.Group("/api/game")

	g.Get("/preview/:code", func(c *fiber.Ctx) error {
		meta, players, err := svc.Preview(c.UserContext(), c.Params("code"))
		if err != nil {
			return fail(c, err)
		}
		return c.JSON(fiber.Map{"sessionId": meta.SessionID, "topic": meta.Topic, "questionCount": meta.QuestionCount,
			"status": meta.Status, "playerCount": len(players)})
	})

	g.Post("/join", func(c *fiber.Ctx) error {
		var body struct {
			JoinCode string          `json:"joinCode"`
			Avatar   *clients.Avatar `json:"avatar"`
		}
		if err := c.BodyParser(&body); err != nil || body.JoinCode == "" {
			return fiber.NewError(fiber.StatusBadRequest, "joinCode requerido")
		}
		token, err := bearer(c)
		if err != nil {
			return err
		}
		meta, player, err := svc.Join(c.UserContext(), token, body.JoinCode, body.Avatar)
		if err != nil {
			return fail(c, err)
		}
		return c.JSON(fiber.Map{"sessionId": meta.SessionID, "topic": meta.Topic, "status": meta.Status, "player": player})
	})

	g.Get("/sessions/:id/lobby", func(c *fiber.Ctx) error {
		meta, players, err := svc.Lobby(c.UserContext(), c.Params("id"))
		if err != nil {
			return fail(c, err)
		}
		return c.JSON(fiber.Map{"sessionId": meta.SessionID, "topic": meta.Topic, "status": meta.Status, "players": players})
	})
}

func bearer(c *fiber.Ctx) (string, error) {
	h := c.Get(fiber.HeaderAuthorization)
	if !strings.HasPrefix(h, "Bearer ") {
		return "", fiber.NewError(fiber.StatusUnauthorized, "falta Bearer token")
	}
	return h[7:], nil
}

func fail(c *fiber.Ctx, err error) error {
	code := fiber.StatusInternalServerError
	switch {
	case errors.Is(err, clients.ErrUnauthorized):
		code = fiber.StatusUnauthorized
	case errors.Is(err, game.ErrForbidden):
		code = fiber.StatusForbidden
	case errors.Is(err, clients.ErrNotFound), errors.Is(err, store.ErrNoRoom):
		code = fiber.StatusNotFound
	case errors.Is(err, game.ErrStarted):
		code = fiber.StatusConflict
	case errors.Is(err, clients.ErrUnavailable):
		code = fiber.StatusServiceUnavailable
	}
	if code >= 500 {
		log.Printf("%s %s: %v", c.Method(), c.Path(), err)
	}
	return c.Status(code).JSON(fiber.Map{"error": err.Error()})
}
