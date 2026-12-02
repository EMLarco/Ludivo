package sandbox

import (
	"testing"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
)

func TestScore(t *testing.T) {
	q := modules.Question{Options: []string{"a", "b", "c"}, CorrectIndex: 1}
	if got := New().Score(q, 1, 0); got != 10 {
		t.Fatalf("acierto = %d, quiero 10", got)
	}
	if got := New().Score(q, 2, 0); got != 0 {
		t.Fatalf("fallo = %d, quiero 0", got)
	}
}

func TestCoinsExamples(t *testing.T) {
	cases := []struct{ score, rank, want int }{
		{50, 1, 45}, // 25 + 20
		{30, 2, 25}, // 15 + 10
		{0, 4, 5},   // mínimo
		{0, 1, 20},
		{1000, 1, 100}, // máximo
	}
	for _, c := range cases {
		if got := New().Coins(modules.PlayerResult{Score: c.score, Rank: c.rank}, 10); got != c.want {
			t.Errorf("Coins(score=%d, rank=%d) = %d, quiero %d", c.score, c.rank, got, c.want)
		}
	}
}

func TestCoinsAlwaysInRange(t *testing.T) {
	for score := 0; score <= 2000; score += 10 {
		for rank := 1; rank <= 40; rank++ {
			if c := New().Coins(modules.PlayerResult{Score: score, Rank: rank}, 40); c < 5 || c > 100 {
				t.Fatalf("Coins(score=%d, rank=%d) = %d fuera de [5,100]", score, rank, c)
			}
		}
	}
}
