// Package sandbox es el juego base de Fase 1: preguntas con temporizador, +10 por acierto.
package sandbox

import (
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
)

const (
	Type          = "SANDBOX"
	PointsCorrect = 10
)

var rankBonus = map[int]int{1: 20, 2: 10, 3: 5}

type Module struct{}

func New() Module { return Module{} }

func (Module) Type() string { return Type }
func (Module) Name() string { return "Sandbox" }

func (Module) Score(q modules.Question, answerIndex int, _ time.Duration) int {
	if answerIndex == q.CorrectIndex {
		return PointsCorrect
	}
	return 0
}

// Coins: la mitad de los puntos + bonus de podio (20/10/5), en [5, 100].
func (Module) Coins(r modules.PlayerResult, _ int) int {
	return min(max(r.Score/2+rankBonus[r.Rank], modules.MinCoins), modules.MaxCoins)
}
