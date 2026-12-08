// Package store guarda el estado de las salas en Redis: cualquier instancia de game-service
// puede atender a cualquier jugador.
package store

import (
	"context"
	"encoding/json"
	"errors"
	"sort"
	"strconv"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/clients"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
	"github.com/redis/go-redis/v9"
)

var ErrNoRoom = errors.New("sala no existe")

const (
	StatusLobby    = "LOBBY"
	StatusVoting   = "VOTING"
	StatusPlaying  = "PLAYING"
	StatusFinished = "FINISHED"

	ttl = 24 * time.Hour // las salas son efímeras
)

type Meta struct {
	SessionID      string     `json:"sessionId"`
	JoinCode       string     `json:"joinCode"`
	TeacherID      string     `json:"teacherId"`
	Topic          string     `json:"topic"`
	QuestionCount  int        `json:"questionCount"`
	Status         string     `json:"status"`
	GameType       string     `json:"gameType,omitempty"`
	CurrentIndex   int        `json:"currentIndex"`
	QuestionEndsAt int64      `json:"questionEndsAt,omitempty"` // unix ms
	VoteOptions    []string   `json:"voteOptions,omitempty"`
	VoteEndsAt     int64      `json:"voteEndsAt,omitempty"` // unix ms
	Selection      *Selection `json:"selection,omitempty"`
}

// Selection resume cómo se eligió el juego; viaja en game.finished hasta results-service.
type Selection struct {
	Mode       string         `json:"mode"` // TEACHER_CHOICE | VOTE
	Tally      map[string]int `json:"tally,omitempty"`
	Winner     string         `json:"winner"`
	Overridden bool           `json:"overridden"` // el docente impuso otro juego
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

// TryStart toma el candado de inicio de la sala: solo una instancia ejecuta el bucle de juego.
func (s *Store) TryStart(ctx context.Context, sessionID string) (bool, error) {
	return s.rdb.SetNX(ctx, key(sessionID, "started"), 1, ttl).Result()
}

func (s *Store) SetQuestions(ctx context.Context, sessionID string, qs []modules.Question) error {
	b, err := json.Marshal(qs)
	if err != nil {
		return err
	}
	return s.rdb.Set(ctx, key(sessionID, "questions"), b, ttl).Err()
}

func (s *Store) Questions(ctx context.Context, sessionID string) ([]modules.Question, error) {
	b, err := s.rdb.Get(ctx, key(sessionID, "questions")).Bytes()
	if err != nil {
		return nil, err
	}
	var qs []modules.Question
	return qs, json.Unmarshal(b, &qs)
}

// RecordAnswer guarda la primera respuesta del jugador a la pregunta idx; las siguientes devuelven false.
func (s *Store) RecordAnswer(ctx context.Context, sessionID string, idx int, playerID string, answer int) (bool, error) {
	k := key(sessionID, "answers:"+strconv.Itoa(idx))
	first, err := s.rdb.HSetNX(ctx, k, playerID, answer).Result()
	if err == nil {
		s.rdb.Expire(ctx, k, ttl)
	}
	return first, err
}

func (s *Store) AnswerCount(ctx context.Context, sessionID string, idx int) (int64, error) {
	return s.rdb.HLen(ctx, key(sessionID, "answers:"+strconv.Itoa(idx))).Result()
}

func (s *Store) AddScore(ctx context.Context, sessionID, playerID string, points int, correct bool) error {
	_, err := s.rdb.TxPipelined(ctx, func(p redis.Pipeliner) error {
		p.HIncrBy(ctx, key(sessionID, "scores"), playerID, int64(points))
		if correct {
			p.HIncrBy(ctx, key(sessionID, "correct"), playerID, 1)
		}
		p.Expire(ctx, key(sessionID, "scores"), ttl)
		p.Expire(ctx, key(sessionID, "correct"), ttl)
		return nil
	})
	return err
}

type RankEntry struct {
	Rank        int            `json:"rank"`
	PlayerID    string         `json:"playerId"`
	DisplayName string         `json:"displayName"`
	Role        string         `json:"role"`
	Avatar      clients.Avatar `json:"avatar"`
	Score       int            `json:"score"`
	Correct     int            `json:"correct"`
}

// Ranking: más puntos primero; empate -> más aciertos; empate -> quien llegó antes.
func (s *Store) Ranking(ctx context.Context, sessionID string) ([]RankEntry, error) {
	players, err := s.Players(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	scores, err := s.rdb.HGetAll(ctx, key(sessionID, "scores")).Result()
	if err != nil {
		return nil, err
	}
	correct, err := s.rdb.HGetAll(ctx, key(sessionID, "correct")).Result()
	if err != nil {
		return nil, err
	}
	out := make([]RankEntry, len(players))
	for i, p := range players { // players ya viene por orden de llegada
		sc, _ := strconv.Atoi(scores[p.ID])
		co, _ := strconv.Atoi(correct[p.ID])
		out[i] = RankEntry{PlayerID: p.ID, DisplayName: p.DisplayName, Role: p.Role, Avatar: p.Avatar, Score: sc, Correct: co}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Score != out[j].Score {
			return out[i].Score > out[j].Score
		}
		return out[i].Correct > out[j].Correct
	})
	for i := range out {
		out[i].Rank = i + 1
	}
	return out, nil
}

var ErrNoPodium = errors.New("la partida aún no terminó")

func (s *Store) SetPodium(ctx context.Context, sessionID string, v any) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return s.rdb.Set(ctx, key(sessionID, "podium"), b, ttl).Err()
}

func (s *Store) Podium(ctx context.Context, sessionID string) (json.RawMessage, error) {
	b, err := s.rdb.Get(ctx, key(sessionID, "podium")).Bytes()
	if errors.Is(err, redis.Nil) {
		return nil, ErrNoPodium
	}
	return b, err
}

// SetVote guarda el voto del jugador; votar de nuevo reemplaza el anterior (upsert).
func (s *Store) SetVote(ctx context.Context, sessionID, playerID, gameType string) error {
	k := key(sessionID, "votes")
	if err := s.rdb.HSet(ctx, k, playerID, gameType).Err(); err != nil {
		return err
	}
	return s.rdb.Expire(ctx, k, ttl).Err()
}

func (s *Store) Tally(ctx context.Context, sessionID string) (map[string]int, error) {
	votes, err := s.rdb.HGetAll(ctx, key(sessionID, "votes")).Result()
	if err != nil {
		return nil, err
	}
	tally := map[string]int{}
	for _, g := range votes {
		tally[g]++
	}
	return tally, nil
}

// TryCloseVote: el temporizador y el docente pueden cerrar a la vez; solo uno gana.
func (s *Store) TryCloseVote(ctx context.Context, sessionID string) (bool, error) {
	return s.rdb.SetNX(ctx, key(sessionID, "vote-closed"), 1, ttl).Result()
}

func (s *Store) Ping(ctx context.Context) error { return s.rdb.Ping(ctx).Err() }

// Outbox: eventos que RabbitMQ no aceptó. Se reintentan en segundo plano (FlushOutbox en game).
const outboxKey = "outbox:game.events"

type OutboxItem struct {
	Exchange   string `json:"exchange"`
	RoutingKey string `json:"routingKey"`
	ID         string `json:"id"`
	Body       []byte `json:"body"`
}

func (s *Store) OutboxPush(ctx context.Context, it OutboxItem) error {
	b, _ := json.Marshal(it)
	return s.rdb.RPush(ctx, outboxKey, b).Err()
}

// OutboxPeek devuelve el más antiguo sin sacarlo (ok=false si está vacía).
func (s *Store) OutboxPeek(ctx context.Context) (OutboxItem, bool, error) {
	b, err := s.rdb.LIndex(ctx, outboxKey, 0).Bytes()
	if errors.Is(err, redis.Nil) {
		return OutboxItem{}, false, nil
	}
	if err != nil {
		return OutboxItem{}, false, err
	}
	var it OutboxItem
	return it, true, json.Unmarshal(b, &it)
}

func (s *Store) OutboxPop(ctx context.Context) error { return s.rdb.LPop(ctx, outboxKey).Err() }

func (s *Store) OutboxLen(ctx context.Context) (int64, error) {
	return s.rdb.LLen(ctx, outboxKey).Result()
}
