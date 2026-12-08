package game_test

import (
	"context"
	"testing"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/game"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/testkit"
)

// RabbitMQ caído al terminar la partida: game.finished no se pierde, queda en el outbox y se reenvía.
func TestGameFinishedGoesToOutboxAndIsFlushed(t *testing.T) {
	svc, mq := testkit.Service(t)
	svc.Questions = testkit.Questions{Qs: []modules.Question{
		{ID: "q", Text: "¿?", Options: []string{"a", "b"}, CorrectIndex: 0, TimeLimit: 100 * time.Millisecond},
	}}
	ana, _ := lobby(t, svc)
	ctx := context.Background()
	mq.SetDown(true)
	if err := svc.StartGame(ctx, testkit.SessionID, "SANDBOX"); err != nil {
		t.Fatal(err)
	}
	waitFor(t, ana, "game.finished") // los jugadores ven el podio aunque RabbitMQ esté caído

	var pending int64
	for deadline := time.Now().Add(3 * time.Second); pending == 0 && time.Now().Before(deadline); time.Sleep(50 * time.Millisecond) {
		pending, _ = svc.Store.OutboxLen(ctx)
	}
	if pending != 1 || len(mq.Messages()) != 0 {
		t.Fatalf("outbox=%d publicados=%d", pending, len(mq.Messages()))
	}
	if n, err := svc.FlushOutbox(ctx); n != 0 || err == nil {
		t.Fatalf("con RabbitMQ caído no debe vaciar: n=%d err=%v", n, err)
	}
	mq.SetDown(false)
	if n, err := svc.FlushOutbox(ctx); n != 1 || err != nil {
		t.Fatalf("flush: n=%d err=%v", n, err)
	}
	if msgs := mq.Messages(); len(msgs) != 1 || msgs[0].ID != testkit.SessionID {
		t.Fatalf("reenviado: %+v", msgs)
	}
	if left, _ := svc.Store.OutboxLen(ctx); left != 0 {
		t.Fatalf("outbox no quedó vacío: %d", left)
	}
}

// Redis caído: los eventos siguen llegando a los clientes conectados a esta instancia.
func TestBroadcastFallsBackToLocalWhenRedisIsDown(t *testing.T) {
	svc, _, mr := testkit.ServiceWithRedis(t)
	ctx := context.Background()
	c := game.NewClient("s1", "p1", "STUDENT")
	if err := svc.Hub.Add(ctx, c); err != nil {
		t.Fatal(err)
	}
	mr.Close()
	if err := svc.Hub.Broadcast(ctx, "s1", game.Event{Type: "ping", Payload: map[string]any{}}); err == nil {
		t.Fatal("Broadcast debe reportar el error de Redis")
	}
	waitFor(t, c, "ping")
}
