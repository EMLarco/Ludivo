package game

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/store"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/trace"
)

var (
	ErrUnknownGame     = errors.New("tipo de juego no registrado")
	ErrNotPlaying      = errors.New("no hay pregunta activa")
	ErrLate            = errors.New("tiempo agotado o pregunta ya cerrada")
	ErrAlreadyAnswered = errors.New("ya respondiste esta pregunta")
	ErrBadAnswer       = errors.New("opción inválida")
	ErrNoQuestions     = errors.New("la sesión no tiene preguntas")
)

var tracer = otel.Tracer("game-service/game")

// StartGame carga las preguntas (gRPC a question-service), pasa la sala a PLAYING y lanza el bucle.
func (s *Service) StartGame(ctx context.Context, sessionID, gameType string) error {
	mod, ok := s.Registry.Get(gameType)
	if !ok {
		return fmt.Errorf("%w: %s", ErrUnknownGame, gameType)
	}
	meta, err := s.Store.Meta(ctx, sessionID)
	if err != nil {
		return err
	}
	if meta.Status != store.StatusLobby && meta.Status != store.StatusVoting {
		return ErrStarted
	}
	qs, err := s.Questions.Questions(ctx, sessionID)
	if err != nil {
		return err
	}
	if len(qs) == 0 {
		return ErrNoQuestions
	}
	if first, err := s.Store.TryStart(ctx, sessionID); err != nil || !first {
		return errors.Join(ErrStarted, err) // doble clic o dos instancias: solo una gana
	}
	if err := s.Store.SetQuestions(ctx, sessionID, qs); err != nil {
		return err
	}
	meta.Status, meta.GameType, meta.QuestionCount = store.StatusPlaying, gameType, len(qs)
	if meta.Selection == nil {
		meta.Selection = &store.Selection{Mode: "TEACHER_CHOICE", Winner: gameType}
	}
	if err := s.Store.SaveMeta(ctx, meta); err != nil {
		return err
	}
	s.broadcast(ctx, sessionID, "game.started", map[string]any{"gameType": gameType, "name": mod.Name(), "questionCount": len(qs)})

	// La partida dura más que la petición HTTP: contexto sin cancelación, pero hijo de la misma traza para
	// ver en Jaeger todo el flujo (auth Java -> game Go -> RabbitMQ -> profile Node + results C#).
	runCtx, span := tracer.Start(trace.ContextWithSpanContext(context.Background(), trace.SpanContextFromContext(ctx)), "game.run")
	go func() {
		defer span.End()
		if err := s.run(runCtx, meta, mod, qs); err != nil {
			span.RecordError(err)
			log.Printf("partida %s: %v", sessionID, err)
		}
	}()
	return nil
}

func (s *Service) run(ctx context.Context, meta store.Meta, mod modules.GameModule, qs []modules.Question) error {
	for i, q := range qs {
		ends := s.now().Add(q.TimeLimit)
		meta.CurrentIndex, meta.QuestionEndsAt = i, ends.UnixMilli()
		if err := s.Store.SaveMeta(ctx, meta); err != nil {
			return err
		}
		s.broadcast(ctx, meta.SessionID, "question.new", map[string]any{
			"index": i, "total": len(qs), "text": q.Text, "options": q.Options, // nunca la respuesta correcta
			"timeLimitSeconds": int(q.TimeLimit.Seconds()), "endsAt": meta.QuestionEndsAt,
		})
		s.waitAnswers(ctx, meta.SessionID, i, ends)

		meta.QuestionEndsAt = 0 // cierra la pregunta: respuestas tardías -> ErrLate
		if err := s.Store.SaveMeta(ctx, meta); err != nil {
			return err
		}
		s.broadcast(ctx, meta.SessionID, "question.ended", map[string]any{"index": i, "correctIndex": q.CorrectIndex})
		ranking, err := s.Store.Ranking(ctx, meta.SessionID)
		if err != nil {
			return err
		}
		s.broadcast(ctx, meta.SessionID, "ranking.updated", map[string]any{"ranking": ranking})
		time.Sleep(s.BetweenQuestions) // también tras la última: que se vea la respuesta antes del podio
	}
	return s.finish(ctx, meta, mod)
}

// waitAnswers vuelve al vencer el tiempo o cuando todos respondieron (las respuestas
// pueden entrar por cualquier instancia, así que se cuentan en Redis).
func (s *Service) waitAnswers(ctx context.Context, sessionID string, idx int, ends time.Time) {
	tick := time.NewTicker(100 * time.Millisecond)
	defer tick.Stop()
	for s.now().Before(ends) {
		players, err1 := s.Store.Players(ctx, sessionID)
		answered, err2 := s.Store.AnswerCount(ctx, sessionID, idx)
		if err1 == nil && err2 == nil && len(players) > 0 && answered >= int64(len(players)) {
			return
		}
		<-tick.C
	}
}

// FinalResult es la fila del podio/ranking final con las monedas ganadas.
type FinalResult struct {
	store.RankEntry
	Coins    int     `json:"coins"`
	Accuracy float64 `json:"accuracy"` // aciertos / preguntas
}

// GameFinished es el evento game.finished (exchange game.events). Lo consumen results- y profile-service.
type GameFinished struct {
	EventID       string           `json:"eventId"` // = sessionId: una partida termina una vez -> consumidores idempotentes
	SessionID     string           `json:"sessionId"`
	TeacherID     string           `json:"teacherId"`
	GameType      string           `json:"gameType"`
	Topic         string           `json:"topic"`
	QuestionCount int              `json:"questionCount"`
	FinishedAt    time.Time        `json:"finishedAt"`
	Selection     *store.Selection `json:"selection"`
	Players       []FinalResult    `json:"players"`
}

// finish: ranking final -> monedas (GameModule, acotadas a [5,100]) -> podio -> WS + RabbitMQ.
func (s *Service) finish(ctx context.Context, meta store.Meta, mod modules.GameModule) error {
	ranking, err := s.Store.Ranking(ctx, meta.SessionID)
	if err != nil {
		return err
	}
	results := make([]FinalResult, len(ranking))
	for i, r := range ranking {
		pr := modules.PlayerResult{PlayerID: r.PlayerID, Score: r.Score, Correct: r.Correct, Rank: r.Rank}
		results[i] = FinalResult{RankEntry: r, Coins: modules.Coins(mod, pr, len(ranking)),
			Accuracy: float64(r.Correct) / float64(max(meta.QuestionCount, 1))}
	}
	final := map[string]any{"ranking": results, "podium": results[:min(3, len(results))]}
	if err := s.Store.SetPodium(ctx, meta.SessionID, final); err != nil {
		return err
	}
	meta.Status = store.StatusFinished
	if err := s.Store.SaveMeta(ctx, meta); err != nil {
		return err
	}
	s.broadcast(ctx, meta.SessionID, "game.finished", final)

	ev := GameFinished{EventID: meta.SessionID, SessionID: meta.SessionID, TeacherID: meta.TeacherID,
		GameType: meta.GameType, Topic: meta.Topic, QuestionCount: meta.QuestionCount,
		FinishedAt: s.now().UTC(), Selection: meta.Selection, Players: results}
	return s.publishFinished(ctx, ev)
}

func (s *Service) publishFinished(ctx context.Context, ev GameFinished) error {
	body, err := json.Marshal(ev)
	if err != nil {
		return err
	}
	for attempt := 0; ; attempt++ {
		err = s.MQ.Publish(ctx, "game.events", "game.finished", ev.EventID, body)
		if err == nil {
			return nil
		}
		if attempt == 2 {
			break
		}
		time.Sleep(time.Duration(attempt+1) * 500 * time.Millisecond)
	}
	// RabbitMQ sigue caído: el evento queda en el outbox (Redis) y FlushOutbox lo reenvía cuando vuelva.
	log.Printf("game.finished %s al outbox: %v", ev.EventID, err)
	return s.Store.OutboxPush(ctx, store.OutboxItem{Exchange: "game.events", RoutingKey: "game.finished", ID: ev.EventID, Body: body})
}

// FlushOutbox reenvía en orden lo pendiente; se detiene en el primer fallo. Los consumidores son
// idempotentes por eventId, así que un reenvío duplicado (dos instancias) no duplica monedas ni reportes.
func (s *Service) FlushOutbox(ctx context.Context) (int, error) {
	sent := 0
	for {
		it, ok, err := s.Store.OutboxPeek(ctx)
		if err != nil || !ok {
			return sent, err
		}
		if err := s.MQ.Publish(ctx, it.Exchange, it.RoutingKey, it.ID, it.Body); err != nil {
			return sent, err
		}
		if err := s.Store.OutboxPop(ctx); err != nil {
			return sent, err
		}
		sent++
	}
}

type AnswerResult struct {
	QuestionIndex int  `json:"questionIndex"`
	Correct       bool `json:"correct"`
	Points        int  `json:"points"`
}

func (s *Service) Answer(ctx context.Context, sessionID, playerID string, qIndex, aIndex int) (AnswerResult, error) {
	meta, err := s.Store.Meta(ctx, sessionID)
	if err != nil {
		return AnswerResult{}, err
	}
	if meta.Status != store.StatusPlaying || qIndex != meta.CurrentIndex {
		return AnswerResult{}, ErrNotPlaying
	}
	now := s.now()
	if meta.QuestionEndsAt == 0 || now.UnixMilli() > meta.QuestionEndsAt {
		return AnswerResult{}, ErrLate
	}
	qs, err := s.Store.Questions(ctx, sessionID)
	if err != nil {
		return AnswerResult{}, err
	}
	q := qs[qIndex]
	if aIndex < 0 || aIndex >= len(q.Options) {
		return AnswerResult{}, ErrBadAnswer
	}
	first, err := s.Store.RecordAnswer(ctx, sessionID, qIndex, playerID, aIndex)
	if err != nil {
		return AnswerResult{}, err
	}
	if !first {
		return AnswerResult{}, ErrAlreadyAnswered
	}
	mod, ok := s.Registry.Get(meta.GameType)
	if !ok {
		return AnswerResult{}, ErrUnknownGame
	}
	elapsed := q.TimeLimit - time.UnixMilli(meta.QuestionEndsAt).Sub(now)
	points := mod.Score(q, aIndex, elapsed)
	correct := aIndex == q.CorrectIndex
	if err := s.Store.AddScore(ctx, sessionID, playerID, points, correct); err != nil {
		return AnswerResult{}, err
	}
	if answered, err := s.Store.AnswerCount(ctx, sessionID, qIndex); err == nil {
		s.broadcast(ctx, sessionID, "answer.count", map[string]any{"index": qIndex, "answered": answered})
	}
	return AnswerResult{QuestionIndex: qIndex, Correct: correct, Points: points}, nil
}

// HandleMessage procesa lo que manda un cliente por WS.
func (s *Service) HandleMessage(ctx context.Context, c *Client, raw []byte) {
	var msg struct {
		Type    string          `json:"type"`
		Payload json.RawMessage `json:"payload"`
	}
	if err := json.Unmarshal(raw, &msg); err != nil {
		s.Hub.Send(c, errorEvent("JSON inválido"))
		return
	}
	ctx, span := tracer.Start(ctx, "ws "+msg.Type)
	defer span.End()
	switch msg.Type {
	case "player.answer":
		if c.Role == "TEACHER" {
			s.Hub.Send(c, errorEvent(ErrForbidden.Error()))
			return
		}
		var a struct {
			QuestionIndex int `json:"questionIndex"`
			AnswerIndex   int `json:"answerIndex"`
		}
		if err := json.Unmarshal(msg.Payload, &a); err != nil {
			s.Hub.Send(c, errorEvent("payload inválido"))
			return
		}
		res, err := s.Answer(ctx, c.SessionID, c.PlayerID, a.QuestionIndex, a.AnswerIndex)
		if err != nil {
			s.Hub.Send(c, errorEvent(err.Error()))
			return
		}
		s.Hub.Send(c, Event{Type: "answer.result", Payload: res})
	case "player.vote":
		if c.Role == "TEACHER" {
			s.Hub.Send(c, errorEvent(ErrForbidden.Error()))
			return
		}
		var v struct {
			GameType string `json:"gameType"`
		}
		if err := json.Unmarshal(msg.Payload, &v); err != nil {
			s.Hub.Send(c, errorEvent("payload inválido"))
			return
		}
		if _, err := s.Vote(ctx, c.SessionID, c.PlayerID, v.GameType); err != nil {
			s.Hub.Send(c, errorEvent(err.Error()))
		}
	default:
		s.Hub.Send(c, errorEvent("mensaje no soportado: "+msg.Type))
	}
}

func errorEvent(msg string) Event {
	return Event{Type: "error", Payload: map[string]string{"message": msg}}
}

func (s *Service) broadcast(ctx context.Context, sessionID, typ string, payload any) {
	if err := s.Hub.Broadcast(ctx, sessionID, Event{Type: typ, Payload: payload}); err != nil {
		log.Printf("broadcast %s: %v", typ, err)
	}
}
