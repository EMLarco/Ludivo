package game_test

import (
	"context"
	"errors"
	"testing"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/game"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules/fake"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/testkit"
)

func vote(svc *game.Service, c *game.Client, gameType string) {
	svc.HandleMessage(context.Background(), c, []byte(`{"type":"player.vote","payload":{"gameType":"`+gameType+`"}}`))
}

func TestTiebreakIsDeterministic(t *testing.T) {
	opts := []string{"FISHING", "QUIZ", "SANDBOX"}
	cases := []struct {
		tally map[string]int
		want  string
	}{
		{map[string]int{}, "FISHING"},                        // sin votos -> el primero
		{map[string]int{"SANDBOX": 2, "QUIZ": 1}, "SANDBOX"}, // mayoría
		{map[string]int{"SANDBOX": 2, "QUIZ": 2}, "QUIZ"},    // empate -> orden de options
		{map[string]int{"NOPE": 9, "SANDBOX": 1}, "SANDBOX"}, // votos a opciones ajenas no cuentan
	}
	for _, c := range cases {
		for i := 0; i < 20; i++ { // el orden de los mapas es aleatorio en Go: debe dar siempre lo mismo
			if got := game.Tiebreak(c.tally, opts); got != c.want {
				t.Fatalf("Tiebreak(%v) = %s, want %s", c.tally, got, c.want)
			}
		}
	}
}

func votingRoom(t *testing.T) (*game.Service, *game.Client, *game.Client) {
	svc, _ := testkit.Service(t)
	if err := svc.Registry.Register(fake.Module{GameType: "QUIZ", Points: 10, FixedCoins: 10}); err != nil {
		t.Fatal(err)
	}
	ana, beto := lobby(t, svc)
	ctx := context.Background()
	if err := svc.StartVote(ctx, "ana", testkit.SessionID, 0); !errors.Is(err, game.ErrForbidden) {
		t.Fatalf("un estudiante no abre votaciones: %v", err)
	}
	if err := svc.StartVote(ctx, "teacher", testkit.SessionID, 0); err != nil {
		t.Fatal(err)
	}
	if opts := waitFor(t, ana, "vote.started")["options"].([]any); len(opts) != 2 || opts[0] != "QUIZ" {
		t.Fatalf("opciones: %v", opts)
	}
	return svc, ana, beto
}

func TestVoteUpsertTallyAndTiebreak(t *testing.T) {
	svc, ana, beto := votingRoom(t)
	ctx := context.Background()

	vote(svc, ana, "SANDBOX")
	waitFor(t, beto, "vote.tally")
	vote(svc, ana, "QUIZ") // cambio de voto: reemplaza, no suma
	if tally := waitFor(t, beto, "vote.tally")["tally"].(map[string]any); tally["QUIZ"] != 1.0 || tally["SANDBOX"] != nil {
		t.Fatalf("tally tras cambiar voto: %v", tally)
	}
	vote(svc, beto, "SANDBOX")
	waitFor(t, ana, "vote.tally")
	vote(svc, beto, "NOPE")
	if e := waitFor(t, beto, "error"); e["message"] != game.ErrBadVote.Error() {
		t.Fatalf("voto inválido: %v", e)
	}

	if err := svc.FinishVote(ctx, "teacher", testkit.SessionID, ""); err != nil {
		t.Fatal(err)
	}
	fin := waitFor(t, ana, "vote.finished")
	if fin["winner"] != "QUIZ" || fin["overridden"] != false || fin["mode"] != "VOTE" { // 1-1 -> QUIZ (orden alfabético)
		t.Fatalf("vote.finished: %v", fin)
	}
	if g := waitFor(t, ana, "game.started"); g["gameType"] != "QUIZ" {
		t.Fatalf("game.started: %v", g)
	}
	if err := svc.FinishVote(ctx, "teacher", testkit.SessionID, ""); !errors.Is(err, game.ErrNotVoting) {
		t.Fatalf("cerrar dos veces: %v", err)
	}
	vote(svc, ana, "SANDBOX")
	if e := waitFor(t, ana, "error"); e["message"] != game.ErrNotVoting.Error() {
		t.Fatalf("votar con la votación cerrada: %v", e)
	}
}

func TestTeacherOverride(t *testing.T) {
	svc, ana, beto := votingRoom(t)
	ctx := context.Background()
	vote(svc, ana, "QUIZ")
	vote(svc, beto, "QUIZ")
	if err := svc.FinishVote(ctx, "teacher", testkit.SessionID, "NOPE"); !errors.Is(err, game.ErrBadVote) {
		t.Fatalf("override inválido: %v", err)
	}
	if err := svc.FinishVote(ctx, "teacher", testkit.SessionID, "SANDBOX"); err != nil {
		t.Fatal(err)
	}
	fin := waitFor(t, beto, "vote.finished")
	if fin["winner"] != "SANDBOX" || fin["overridden"] != true || fin["tally"].(map[string]any)["QUIZ"] != 2.0 {
		t.Fatalf("override: %v", fin)
	}
	meta, err := svc.Store.Meta(ctx, testkit.SessionID)
	if err != nil || meta.GameType != "SANDBOX" || meta.Selection == nil || !meta.Selection.Overridden {
		t.Fatalf("meta tras override: %+v %v", meta, err)
	}
}
