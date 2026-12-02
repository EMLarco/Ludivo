package game_test

import (
	"context"
	"testing"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/game"
	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
)

func recv(t *testing.T, c *game.Client) string {
	t.Helper()
	select {
	case b := <-c.Messages():
		return string(b)
	case <-time.After(500 * time.Millisecond): // DoD: <500 ms
		t.Fatal("evento no recibido en 500 ms")
		return ""
	}
}

// Dos Hubs sobre el mismo Redis = dos instancias de game-service.
func TestBroadcastCrossesInstances(t *testing.T) {
	mr := miniredis.RunT(t)
	ctx := context.Background()
	instA := game.NewHub(redis.NewClient(&redis.Options{Addr: mr.Addr()}))
	instB := game.NewHub(redis.NewClient(&redis.Options{Addr: mr.Addr()}))

	ana := game.NewClient("s1", "ana", "STUDENT")
	beto := game.NewClient("s1", "beto", "GUEST")
	otherRoom := game.NewClient("s2", "carla", "STUDENT")
	for _, add := range []struct {
		h *game.Hub
		c *game.Client
	}{{instA, ana}, {instB, beto}, {instB, otherRoom}} {
		if err := add.h.Add(ctx, add.c); err != nil {
			t.Fatal(err)
		}
	}

	if err := instB.Broadcast(ctx, "s1", game.Event{Type: "lobby.player.joined", Payload: "x"}); err != nil {
		t.Fatal(err)
	}
	want := `{"type":"lobby.player.joined","payload":"x"}`
	if got := recv(t, ana); got != want {
		t.Fatalf("instancia A recibió %s", got)
	}
	if got := recv(t, beto); got != want {
		t.Fatalf("instancia B recibió %s", got)
	}
	select {
	case b := <-otherRoom.Messages():
		t.Fatalf("otra sala no debe recibir: %s", b)
	case <-time.After(50 * time.Millisecond):
	}

	instA.Remove(ana)
	instA.Send(ana, game.Event{Type: "tarde"}) // enviar a un cliente cerrado no debe hacer panic
}
