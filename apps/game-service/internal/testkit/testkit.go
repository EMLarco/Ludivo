// Package testkit arma un game.Service con Redis en memoria (miniredis) y clientes gRPC falsos.
package testkit

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/clients"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/game"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules/sandbox"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/store"
	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
)

const (
	JoinCode  = "ABC234"
	SessionID = "session-1"
	TeacherID = "teacher-1"
)

// Tokens: el token es la clave; su dueño, el valor.
var Tokens = map[string]clients.Identity{
	"teacher": {ID: TeacherID, Name: "Profe", Role: "TEACHER", Scope: "access"},
	"ana":     {ID: "player-ana", Name: "Ana", Role: "STUDENT", Scope: "access"},
	"beto":    {ID: "player-beto", Name: "Beto", Role: "GUEST", Scope: "guest"},
}

type Auth struct{}

func (Auth) Validate(_ context.Context, token string) (clients.Identity, error) {
	id, ok := Tokens[token]
	if !ok {
		return clients.Identity{}, clients.ErrUnauthorized
	}
	return id, nil
}

type Questions struct{ Qs []modules.Question }

func (q Questions) SessionByCode(_ context.Context, code string) (clients.SessionInfo, error) {
	if code != JoinCode {
		return clients.SessionInfo{}, clients.ErrNotFound
	}
	return clients.SessionInfo{ID: SessionID, TeacherID: TeacherID, Topic: "Volcanes", JoinCode: JoinCode,
		QuestionCount: len(q.Qs)}, nil
}

func (q Questions) Questions(_ context.Context, sessionID string) ([]modules.Question, error) {
	if sessionID != SessionID {
		return nil, clients.ErrNotFound
	}
	return q.Qs, nil
}

// Profiles simula profile-service caído (aún no tiene servidor gRPC).
type Profiles struct{}

func (Profiles) Avatar(context.Context, string) (clients.Avatar, error) {
	return clients.Avatar{}, clients.ErrUnavailable
}

// MQ captura lo publicado en RabbitMQ.
type MQ struct {
	down      bool // simula RabbitMQ caído (SetDown)
	mu        sync.Mutex
	published []Message
}

type Message struct {
	Exchange, RoutingKey, ID string
	Body                     []byte
}

func (m *MQ) Publish(_ context.Context, exchange, routingKey, id string, body []byte) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.down {
		return errors.New("rabbitmq caído")
	}
	m.published = append(m.published, Message{exchange, routingKey, id, body})
	return nil
}

func (m *MQ) SetDown(down bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.down = down
}

func (m *MQ) Messages() []Message {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]Message(nil), m.published...)
}

// DefaultQuestions: 3 preguntas, la correcta siempre es la opción 1, límite de 2 s.
func DefaultQuestions() []modules.Question {
	qs := make([]modules.Question, 3)
	for i := range qs {
		qs[i] = modules.Question{ID: string(rune('a' + i)), Text: "¿Pregunta?", Options: []string{"x", "y", "z"},
			CorrectIndex: 1, TimeLimit: 2 * time.Second}
	}
	return qs
}

func Service(t testing.TB) (*game.Service, *MQ) {
	svc, mq, _ := ServiceWithRedis(t)
	return svc, mq
}

// ServiceWithRedis devuelve también el Redis en memoria, para simular caídas (mr.Close()).
func ServiceWithRedis(t testing.TB) (*game.Service, *MQ, *miniredis.Miniredis) {
	mr := miniredis.RunT(t)
	rdb := redis.NewClient(&redis.Options{Addr: mr.Addr()})
	t.Cleanup(func() { _ = rdb.Close() })
	reg, err := modules.NewRegistry(sandbox.New())
	if err != nil {
		t.Fatal(err)
	}
	mq := &MQ{}
	return &game.Service{Auth: Auth{}, Questions: Questions{Qs: DefaultQuestions()}, Profiles: Profiles{},
		Store: store.New(rdb), Registry: reg, Hub: game.NewHub(rdb), MQ: mq}, mq, mr
}
