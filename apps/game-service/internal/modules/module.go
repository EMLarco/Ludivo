// Package modules define el contrato de un juego (GameModule) y su Registry.
// Añadir un juego = implementar GameModule y registrarlo; el orquestador no cambia (OCP).
package modules

import (
	"fmt"
	"sort"
	"sync"
	"time"
)

const (
	MinCoins = 5
	MaxCoins = 100
)

type Question struct {
	ID           string
	Text         string
	Options      []string
	CorrectIndex int
	TimeLimit    time.Duration
}

// PlayerResult es el resultado final de un jugador; Rank empieza en 1.
type PlayerResult struct {
	PlayerID string
	Score    int
	Correct  int
	Rank     int
}

type GameModule interface {
	Type() string // identificador estable, p. ej. "SANDBOX"
	Name() string
	// Score devuelve los puntos de una respuesta (0 si es incorrecta).
	Score(q Question, answerIndex int, elapsed time.Duration) int
	// Coins devuelve las monedas del resultado final; el Registry garantiza [MinCoins, MaxCoins].
	Coins(r PlayerResult, totalPlayers int) int
}

type Registry struct {
	mu   sync.RWMutex
	mods map[string]GameModule
}

func NewRegistry(mods ...GameModule) (*Registry, error) {
	r := &Registry{mods: map[string]GameModule{}}
	for _, m := range mods {
		if err := r.Register(m); err != nil {
			return nil, err
		}
	}
	return r, nil
}

func (r *Registry) Register(m GameModule) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, dup := r.mods[m.Type()]; dup {
		return fmt.Errorf("game module %q ya registrado", m.Type())
	}
	r.mods[m.Type()] = m
	return nil
}

func (r *Registry) Get(gameType string) (GameModule, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	m, ok := r.mods[gameType]
	return m, ok
}

func (r *Registry) Types() []string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]string, 0, len(r.mods))
	for t := range r.mods {
		out = append(out, t)
	}
	sort.Strings(out)
	return out
}

// Coins aplica el módulo y acota a [MinCoins, MaxCoins]: un módulo defectuoso no puede romper la economía.
func Coins(m GameModule, r PlayerResult, totalPlayers int) int {
	return min(max(m.Coins(r, totalPlayers), MinCoins), MaxCoins)
}
