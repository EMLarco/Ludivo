// Package fake ofrece un GameModule configurable para tests del orquestador.
package fake

import (
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
)

type Module struct {
	GameType   string
	Points     int // puntos por acierto
	FixedCoins int // devuelto tal cual (sin acotar) para probar el clamp del Registry
}

func (m Module) Type() string { return m.GameType }
func (m Module) Name() string { return "Fake " + m.GameType }

func (m Module) Score(q modules.Question, answerIndex int, _ time.Duration) int {
	if answerIndex == q.CorrectIndex {
		return m.Points
	}
	return 0
}

func (m Module) Coins(modules.PlayerResult, int) int { return m.FixedCoins }
