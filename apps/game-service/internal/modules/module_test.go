package modules_test

import (
	"reflect"
	"testing"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules/fake"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules/sandbox"
)

func TestRegistry(t *testing.T) {
	r, err := modules.NewRegistry(sandbox.New(), fake.Module{GameType: "FAKE", Points: 3})
	if err != nil {
		t.Fatal(err)
	}
	if got := r.Types(); !reflect.DeepEqual(got, []string{"FAKE", "SANDBOX"}) {
		t.Fatalf("Types = %v", got)
	}
	if m, ok := r.Get("FAKE"); !ok || m.Score(modules.Question{CorrectIndex: 0}, 0, 0) != 3 {
		t.Fatal("FAKE no se resolvió o no puntúa con su propia regla")
	}
	if _, ok := r.Get("NOPE"); ok {
		t.Fatal("tipo desconocido no debe resolverse")
	}
	if err := r.Register(sandbox.New()); err == nil {
		t.Fatal("registro duplicado debe fallar")
	}
}

func TestCoinsClampProtectsFromBadModules(t *testing.T) {
	if c := modules.Coins(fake.Module{FixedCoins: 9999}, modules.PlayerResult{}, 1); c != modules.MaxCoins {
		t.Fatalf("clamp alto = %d", c)
	}
	if c := modules.Coins(fake.Module{FixedCoins: -3}, modules.PlayerResult{}, 1); c != modules.MinCoins {
		t.Fatalf("clamp bajo = %d", c)
	}
}
