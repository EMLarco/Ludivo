// Package game orquesta las salas: unirse, lobby y (Días 18-20) el ciclo de juego.
package game

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"strings"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/clients"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/store"
)

var (
	ErrForbidden = errors.New("acción no permitida para este rol")
	ErrStarted   = errors.New("la partida ya empezó")
)

// Publisher publica en RabbitMQ (mq.Publisher en producción, un fake en tests).
type Publisher interface {
	Publish(ctx context.Context, exchange, routingKey, messageID string, body []byte) error
}

var DefaultAvatar = clients.Avatar{Color: "#6366f1"}

type Service struct {
	Auth      clients.Auth
	Questions clients.Questions
	Profiles  clients.Profiles
	Store     *store.Store
	Registry  *modules.Registry
	Hub       *Hub
	MQ        Publisher
	Now       func() time.Time
	// BetweenQuestions es la pausa para ver la respuesta correcta y el ranking (main: 3 s; tests: 0).
	BetweenQuestions time.Duration
}

func (s *Service) now() time.Time {
	if s.Now != nil {
		return s.Now()
	}
	return time.Now()
}

// Preview resuelve el código de sala (question-service por gRPC) y abre la sala en Redis si hace falta.
func (s *Service) Preview(ctx context.Context, joinCode string) (store.Meta, []store.Player, error) {
	info, err := s.Questions.SessionByCode(ctx, strings.ToUpper(strings.TrimSpace(joinCode)))
	if err != nil {
		return store.Meta{}, nil, err
	}
	meta, err := s.Store.EnsureRoom(ctx, info)
	if err != nil {
		return store.Meta{}, nil, err
	}
	players, err := s.Store.Players(ctx, meta.SessionID)
	return meta, players, err
}

// Join une a un estudiante o invitado. El docente no juega: controla la sala.
func (s *Service) Join(ctx context.Context, token, joinCode string, avatar *clients.Avatar) (store.Meta, store.Player, error) {
	id, err := s.Auth.Validate(ctx, token)
	if err != nil {
		return store.Meta{}, store.Player{}, err
	}
	if id.Role != "STUDENT" && id.Role != "GUEST" {
		return store.Meta{}, store.Player{}, ErrForbidden
	}
	meta, _, err := s.Preview(ctx, joinCode)
	if err != nil {
		return store.Meta{}, store.Player{}, err
	}
	if meta.Status != store.StatusLobby {
		// solo puede volver quien ya estaba dentro (reconexión)
		p, ok, err := s.Store.Player(ctx, meta.SessionID, id.ID)
		if err != nil {
			return store.Meta{}, store.Player{}, err
		}
		if !ok {
			return store.Meta{}, store.Player{}, ErrStarted
		}
		return meta, p, nil
	}

	p := store.Player{ID: id.ID, DisplayName: id.Name, Role: id.Role, Avatar: DefaultAvatar, JoinedAt: s.now().UnixMilli()}
	if avatar != nil {
		p.Avatar = *avatar
	}
	// profile-service es la fuente de verdad del avatar (y de qué cosméticos puede usar cada rol);
	// si no responde o el jugador aún no tiene perfil, se queda el avatar elegido/por defecto.
	if a, err := s.Profiles.Avatar(ctx, id.ID); err == nil {
		p.Avatar = a
	}
	p, created, err := s.Store.AddPlayer(ctx, meta.SessionID, p)
	if err != nil {
		return store.Meta{}, store.Player{}, err
	}
	if created {
		if err := s.Hub.Broadcast(ctx, meta.SessionID, Event{Type: "lobby.player.joined", Payload: p}); err != nil {
			log.Printf("broadcast lobby.player.joined: %v", err) // el jugador ya está dentro; el lobby se resincroniza al conectar
		}
	}
	return meta, p, nil
}

// Authorize decide quién abre un WebSocket de la sala: su docente o un jugador que ya hizo join.
func (s *Service) Authorize(ctx context.Context, token, sessionID string) (clients.Identity, error) {
	id, err := s.Auth.Validate(ctx, token)
	if err != nil {
		return clients.Identity{}, err
	}
	meta, err := s.Store.Meta(ctx, sessionID)
	if err != nil {
		return clients.Identity{}, err
	}
	if id.Role == "TEACHER" {
		if id.ID != meta.TeacherID {
			return clients.Identity{}, ErrForbidden
		}
		return id, nil
	}
	if _, ok, err := s.Store.Player(ctx, sessionID, id.ID); err != nil || !ok {
		return clients.Identity{}, errors.Join(ErrForbidden, err)
	}
	return id, nil
}

// Snapshot es el primer mensaje de cada conexión: el estado completo de la sala.
func (s *Service) Snapshot(ctx context.Context, sessionID string) (Event, error) {
	meta, players, err := s.Lobby(ctx, sessionID)
	if err != nil {
		return Event{}, err
	}
	payload := map[string]any{
		"sessionId": meta.SessionID, "topic": meta.Topic, "status": meta.Status, "gameType": meta.GameType,
		"questionCount": meta.QuestionCount, "players": players,
	}
	if meta.Status != store.StatusLobby {
		if ranking, err := s.Store.Ranking(ctx, sessionID); err == nil {
			payload["ranking"] = ranking
		}
	}
	if meta.Status == store.StatusVoting {
		tally, _ := s.Store.Tally(ctx, sessionID)
		payload["vote"] = map[string]any{"options": meta.VoteOptions, "endsAt": meta.VoteEndsAt, "tally": tally}
	}
	if meta.Status == store.StatusPlaying && meta.QuestionEndsAt > 0 { // reconexión a mitad de pregunta
		if qs, err := s.Store.Questions(ctx, sessionID); err == nil {
			q := qs[meta.CurrentIndex]
			payload["question"] = map[string]any{"index": meta.CurrentIndex, "total": len(qs), "text": q.Text,
				"options": q.Options, "timeLimitSeconds": int(q.TimeLimit.Seconds()), "endsAt": meta.QuestionEndsAt}
		}
	}
	return Event{Type: "lobby.state", Payload: payload}, nil
}

func (s *Service) Lobby(ctx context.Context, sessionID string) (store.Meta, []store.Player, error) {
	meta, err := s.Store.Meta(ctx, sessionID)
	if err != nil {
		return store.Meta{}, nil, err
	}
	players, err := s.Store.Players(ctx, sessionID)
	return meta, players, err
}

// SelectGame: el docente de la sala elige el juego (modo TEACHER_CHOICE) y la partida empieza.
func (s *Service) SelectGame(ctx context.Context, token, sessionID, gameType string) error {
	if _, err := s.teacherRoom(ctx, token, sessionID); err != nil {
		return err
	}
	return s.StartGame(ctx, sessionID, gameType)
}

func (s *Service) Podium(ctx context.Context, sessionID string) (json.RawMessage, error) {
	return s.Store.Podium(ctx, sessionID)
}
