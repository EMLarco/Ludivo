// Package store guarda el estado de las salas en Redis: cualquier instancia de game-service
// puede atender a cualquier jugador.
package store

import (
	"context"
	"encoding/json"
	"errors"
	"sort"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/clients"
	"github.com/redis/go-redis/v9"
)

var ErrNoRoom = errors.New("sala no existe")

const (
	StatusLobby    = "LOBBY"
	StatusPlaying  = "PLAYING"
	StatusFinished = "FINISHED"

	ttl = 24 * time.Hour // las salas son efímeras
)

type Meta struct {
	SessionID      string `json:"sessionId"`
	JoinCode       string `json:"joinCode"`
	TeacherID      string `json:"teacherId"`
	Topic          string `json:"topic"`
	QuestionCount  int    `json:"questionCount"`
	Status         string `json:"status"`
	GameType       string `json:"gameType,omitempty"`
	CurrentIndex   int    `json:"currentIndex"`
	QuestionEndsAt int64  `json:"questionEndsAt,omitempty"` // unix ms
}

type Player struct {
	ID          string         `json:"id"`
	DisplayName string         `json:"displayName"`
	Role        string         `json:"role"`
	Avatar      clients.Avatar `json:"avatar"`
	JoinedAt    int64          `json:"joinedAt"`
}

type Store struct{ rdb *redis.Client }

func New(rdb *redis.Client) *Store { return &Store{rdb: rdb} }

func key(sessionID, part string) string { return "game:" + sessionID + ":" + part }

// EnsureRoom crea la sala en LOBBY si no existe (SETNX) y devuelve su estado actual.
func (s *Store) EnsureRoom(ctx context.Context, info clients.SessionInfo) (Meta, error) {
	m := Meta{SessionID: info.ID, JoinCode: info.JoinCode, TeacherID: info.TeacherID, Topic: info.Topic,
		QuestionCount: info.QuestionCount, Status: StatusLobby}
	b, _ := json.Marshal(m)
	created, err := s.rdb.SetNX(ctx, key(info.ID, "meta"), b, ttl).Result()
	if err != nil {
		return Meta{}, err
	}
	if created {
		return m, nil
	}
	return s.Meta(ctx, info.ID)
}

func (s *Store) Meta(ctx context.Context, sessionID string) (Meta, error) {
	b, err := s.rdb.Get(ctx, key(sessionID, "meta")).Bytes()
	if errors.Is(err, redis.Nil) {
		return Meta{}, ErrNoRoom
	}
	if err != nil {
		return Meta{}, err
	}
	var m Meta
	return m, json.Unmarshal(b, &m)
}

// SaveMeta la escribe solo el bucle de juego de la sala (un único escritor).
func (s *Store) SaveMeta(ctx context.Context, m Meta) error {
	b, _ := json.Marshal(m)
	return s.rdb.Set(ctx, key(m.SessionID, "meta"), b, redis.KeepTTL).Err()
}

// AddPlayer es idempotente: si el jugador ya estaba (reconexión) devuelve el guardado y created=false.
func (s *Store) AddPlayer(ctx context.Context, sessionID string, p Player) (Player, bool, error) {
	b, _ := json.Marshal(p)
	k := key(sessionID, "players")
	created, err := s.rdb.HSetNX(ctx, k, p.ID, b).Result()
	if err != nil {
		return Player{}, false, err
	}
	s.rdb.Expire(ctx, k, ttl)
	if created {
		return p, true, nil
	}
	existing, ok, err := s.Player(ctx, sessionID, p.ID)
	if err != nil || !ok {
		return Player{}, false, err
	}
	return existing, false, nil
}

func (s *Store) Player(ctx context.Context, sessionID, playerID string) (Player, bool, error) {
	b, err := s.rdb.HGet(ctx, key(sessionID, "players"), playerID).Bytes()
	if errors.Is(err, redis.Nil) {
		return Player{}, false, nil
	}
	if err != nil {
		return Player{}, false, err
	}
	var p Player
	return p, true, json.Unmarshal(b, &p)
}

// Players devuelve los jugadores en orden de llegada.
func (s *Store) Players(ctx context.Context, sessionID string) ([]Player, error) {
	raw, err := s.rdb.HVals(ctx, key(sessionID, "players")).Result()
	if err != nil {
		return nil, err
	}
	out := make([]Player, 0, len(raw))
	for _, r := range raw {
		var p Player
		if err := json.Unmarshal([]byte(r), &p); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].JoinedAt < out[j].JoinedAt })
	return out, nil
}
