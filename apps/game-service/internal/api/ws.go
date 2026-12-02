package api

import (
	"context"
	"log"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/clients"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/game"
	"github.com/gofiber/contrib/websocket"
	"github.com/gofiber/fiber/v2"
)

// RegisterWS expone GET /game/ws?sessionId=...&token=... (el navegador no puede mandar cabeceras en WS).
func RegisterWS(app *fiber.App, svc *game.Service) {
	app.Use("/game/ws", func(c *fiber.Ctx) error {
		if !websocket.IsWebSocketUpgrade(c) {
			return fiber.ErrUpgradeRequired
		}
		id, err := svc.Authorize(c.UserContext(), c.Query("token"), c.Query("sessionId"))
		if err != nil {
			return fail(c, err) // se rechaza antes del upgrade, con código HTTP claro
		}
		c.Locals("identity", id)
		return c.Next()
	})

	app.Get("/game/ws", websocket.New(func(conn *websocket.Conn) {
		ctx := context.Background() // el contexto de Fiber ya no existe tras el upgrade
		id := conn.Locals("identity").(clients.Identity)
		client := game.NewClient(conn.Query("sessionId"), id.ID, id.Role)
		if err := svc.Hub.Add(ctx, client); err != nil {
			log.Printf("ws: suscripción redis: %v", err)
			return
		}

		if snap, err := svc.Snapshot(ctx, client.SessionID); err == nil {
			svc.Hub.Send(client, snap)
		}
		writerDone := make(chan struct{})
		go func() {
			defer close(writerDone)
			for msg := range client.Messages() {
				if err := conn.WriteMessage(websocket.TextMessage, msg); err != nil {
					break
				}
			}
			_ = conn.Close() // desbloquea ReadMessage si el hub nos desconectó
		}()
		for {
			_, msg, err := conn.ReadMessage()
			if err != nil {
				break
			}
			svc.HandleMessage(ctx, client, msg)
		}
		svc.Hub.Remove(client) // cierra Messages(): la escritora termina
		<-writerDone           // la librería recicla conn al volver: nadie debe usarla después
	}))
}
