// Package api expone la lógica de game por REST (Fiber) bajo /api/game.
package api

import (
	"errors"
	"fmt"
	"log"
	"net"
	"strings"
	"time"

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

	g.Get("/games", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{"games": svc.Registry.Types()})
	})

	g.Post("/sessions/:id/select-game", func(c *fiber.Ctx) error {
		var body struct {
			GameType string `json:"gameType"`
		}
		if err := c.BodyParser(&body); err != nil || body.GameType == "" {
			return fiber.NewError(fiber.StatusBadRequest, "gameType requerido")
		}
		token, err := bearer(c)
		if err != nil {
			return err
		}
		if err := svc.SelectGame(c.UserContext(), token, c.Params("id"), body.GameType); err != nil {
			return fail(c, err)
		}
		return c.Status(fiber.StatusAccepted).JSON(fiber.Map{"gameType": body.GameType, "status": store.StatusPlaying})
	})

	g.Post("/sessions/:id/start-vote", func(c *fiber.Ctx) error {
		var body struct {
			DurationSeconds int `json:"durationSeconds"`
		}
		_ = c.BodyParser(&body) // cuerpo opcional
		token, err := bearer(c)
		if err != nil {
			return err
		}
		d := time.Duration(body.DurationSeconds) * time.Second
		if err := svc.StartVote(c.UserContext(), token, c.Params("id"), d); err != nil {
			return fail(c, err)
		}
		return c.Status(fiber.StatusAccepted).JSON(fiber.Map{"status": store.StatusVoting})
	})

	g.Post("/sessions/:id/finish-vote", func(c *fiber.Ctx) error {
		var body struct {
			Override string `json:"override"`
		}
		_ = c.BodyParser(&body)
		token, err := bearer(c)
		if err != nil {
			return err
		}
		if err := svc.FinishVote(c.UserContext(), token, c.Params("id"), body.Override); err != nil {
			return fail(c, err)
		}
		return c.Status(fiber.StatusAccepted).JSON(fiber.Map{"status": store.StatusPlaying})
	})

	g.Get("/sessions/:id/podium", func(c *fiber.Ctx) error {
		podium, err := svc.Podium(c.UserContext(), c.Params("id"))
		if err != nil {
			return fail(c, err)
		}
		c.Set(fiber.HeaderContentType, fiber.MIMEApplicationJSON)
		return c.Send(podium)
	})

	g.Get("/sessions/:id/lobby", func(c *fiber.Ctx) error {
		meta, players, err := svc.Lobby(c.UserContext(), c.Params("id"))
		if err != nil {
			return fail(c, err)
		}
		return c.JSON(fiber.Map{"sessionId": meta.SessionID, "topic": meta.Topic, "status": meta.Status, "players": players})
	})
}

func isNetErr(err error) bool {
	var ne net.Error
	return errors.As(err, &ne)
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
	case errors.Is(err, clients.ErrNotFound), errors.Is(err, store.ErrNoRoom), errors.Is(err, store.ErrNoPodium):
		code = fiber.StatusNotFound
	case errors.Is(err, game.ErrUnknownGame), errors.Is(err, game.ErrNoQuestions), errors.Is(err, game.ErrBadVote):
		code = fiber.StatusUnprocessableEntity
	case errors.Is(err, game.ErrStarted), errors.Is(err, game.ErrNotVoting):
		code = fiber.StatusConflict
	case errors.Is(err, clients.ErrUnavailable):
		code = fiber.StatusServiceUnavailable
	case isNetErr(err): // Redis caído: falla rápido y claro en vez de 500
		code = fiber.StatusServiceUnavailable
		err = fmt.Errorf("estado de partidas no disponible (Redis): %w", err)
	}
	if code >= 500 {
		log.Printf("%s %s: %v", c.Method(), c.Path(), err)
	}
	return c.Status(code).JSON(fiber.Map{"error": err.Error()})
}
