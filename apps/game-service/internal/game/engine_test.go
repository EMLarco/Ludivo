package game_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/game"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/testkit"
)

type event struct {
	Type    string         `json:"type"`
	Payload map[string]any `json:"payload"`
}

// waitFor descarta eventos hasta encontrar uno del tipo pedido.
func waitFor(t *testing.T, c *game.Client, typ string) map[string]any {
	t.Helper()
	deadline := time.After(3 * time.Second)
	for {
		select {
		case b, ok := <-c.Messages():
			if !ok {
				t.Fatalf("cliente cerrado esperando %s", typ)
			}
			var ev event
			if err := json.Unmarshal(b, &ev); err != nil {
				t.Fatal(err)
			}
			if ev.Type == typ {
				return ev.Payload
			}
		case <-deadline:
			t.Fatalf("no llegó %s", typ)
		}
	}
}

func answer(svc *game.Service, c *game.Client, q, a int) {
	svc.HandleMessage(context.Background(), c,
		[]byte(fmt.Sprintf(`{"type":"player.answer","payload":{"questionIndex":%d,"answerIndex":%d}}`, q, a)))
}

// lobby: Ana (student) y Beto (guest) unidos y conectados al hub.
func lobby(t *testing.T, svc *game.Service) (ana, beto *game.Client) {
	ctx := context.Background()
	for _, tok := range []string{"ana", "beto"} {
		if _, _, err := svc.Join(ctx, tok, testkit.JoinCode, nil); err != nil {
			t.Fatal(err)
		}
	}
	ana = game.NewClient(testkit.SessionID, "player-ana", "STUDENT")
	beto = game.NewClient(testkit.SessionID, "player-beto", "GUEST")
	for _, c := range []*game.Client{ana, beto} {
		if err := svc.Hub.Add(ctx, c); err != nil {
			t.Fatal(err)
		}
	}
	return ana, beto
}

func TestFullSandboxGame(t *testing.T) {
	svc, mq := testkit.Service(t)
	ana, beto := lobby(t, svc)
	ctx := context.Background()

	if err := svc.StartGame(ctx, testkit.SessionID, "SANDBOX"); err != nil {
		t.Fatal(err)
	}
	if err := svc.StartGame(ctx, testkit.SessionID, "SANDBOX"); !errors.Is(err, game.ErrStarted) {
		t.Fatalf("doble inicio: %v", err)
	}
	waitFor(t, ana, "game.started")

	for i := 0; i < 3; i++ {
		q := waitFor(t, ana, "question.new")
		if _, leaked := q["correctIndex"]; leaked || q["index"] != float64(i) {
			t.Fatalf("question.new %d: %v", i, q)
		}
		answer(svc, ana, i, 1)  // correcta
		answer(svc, beto, i, 0) // incorrecta
		if r := waitFor(t, ana, "answer.result"); r["correct"] != true || r["points"] != 10.0 {
			t.Fatalf("resultado de Ana: %v", r)
		}
		if r := waitFor(t, beto, "answer.result"); r["correct"] != false || r["points"] != 0.0 {
			t.Fatalf("resultado de Beto: %v", r)
		}
		answer(svc, ana, i, 1)
		if e := waitFor(t, ana, "error"); e["message"] != game.ErrAlreadyAnswered.Error() {
			t.Fatalf("doble respuesta: %v", e)
		}
		// todos respondieron: la pregunta se cierra sin esperar los 2 s
		if e := waitFor(t, ana, "question.ended"); e["correctIndex"] != 1.0 {
			t.Fatalf("question.ended: %v", e)
		}
		top := waitFor(t, beto, "ranking.updated")["ranking"].([]any)[0].(map[string]any)
		if top["displayName"] != "Ana" || top["score"] != float64(10*(i+1)) {
			t.Fatalf("ranking tras pregunta %d: %v", i, top)
		}
	}
	finished := waitFor(t, ana, "game.finished")
	final := finished["ranking"].([]any)
	first, second := final[0].(map[string]any), final[1].(map[string]any)
	// Sandbox: monedas = puntos/2 + bonus de podio (20/10/5), en [5,100]
	if first["score"] != 30.0 || first["coins"] != 35.0 || first["accuracy"] != 1.0 ||
		second["score"] != 0.0 || second["coins"] != 10.0 {
		t.Fatalf("ranking final: %v", final)
	}
	if len(finished["podium"].([]any)) != 2 {
		t.Fatalf("podio: %v", finished["podium"])
	}

	var msgs []testkit.Message
	for deadline := time.Now().Add(time.Second); len(msgs) == 0 && time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
		msgs = mq.Messages()
	}
	if len(msgs) != 1 || msgs[0].Exchange != "game.events" || msgs[0].RoutingKey != "game.finished" || msgs[0].ID != testkit.SessionID {
		t.Fatalf("game.finished en RabbitMQ: %+v", msgs)
	}
	var ev game.GameFinished
	if err := json.Unmarshal(msgs[0].Body, &ev); err != nil || ev.TeacherID != testkit.TeacherID || len(ev.Players) != 2 || ev.Players[0].Coins != 35 ||
		ev.Selection == nil || ev.Selection.Mode != "TEACHER_CHOICE" {
		t.Fatalf("evento: %+v %v", ev, err)
	}
}

func TestQuestionTimesOutAndRejectsLateAnswers(t *testing.T) {
	svc, _ := testkit.Service(t)
	svc.Questions = testkit.Questions{Qs: []modules.Question{
		{ID: "q", Text: "¿?", Options: []string{"a", "b"}, CorrectIndex: 0, TimeLimit: 200 * time.Millisecond},
	}}
	ana, _ := lobby(t, svc)
	if err := svc.StartGame(context.Background(), testkit.SessionID, "SANDBOX"); err != nil {
		t.Fatal(err)
	}
	waitFor(t, ana, "question.new")
	start := time.Now()
	waitFor(t, ana, "question.ended") // nadie responde
	if d := time.Since(start); d > time.Second {
		t.Fatalf("la pregunta tardó %v en cerrarse", d)
	}
	answer(svc, ana, 0, 0)
	if e := waitFor(t, ana, "error"); e["message"] == nil {
		t.Fatal("respuesta tardía aceptada")
	}
}

func TestStartGameValidation(t *testing.T) {
	svc, _ := testkit.Service(t)
	lobby(t, svc)
	if err := svc.StartGame(context.Background(), testkit.SessionID, "NOPE"); !errors.Is(err, game.ErrUnknownGame) {
		t.Fatalf("juego desconocido: %v", err)
	}
	ana := game.NewClient(testkit.SessionID, "player-ana", "STUDENT")
	_ = svc.Hub.Add(context.Background(), ana)
	answer(svc, ana, 0, 1) // aún en LOBBY
	if e := waitFor(t, ana, "error"); e["message"] != game.ErrNotPlaying.Error() {
		t.Fatalf("respuesta en lobby: %v", e)
	}
}
