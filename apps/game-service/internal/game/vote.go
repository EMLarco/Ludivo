package game

import (
	"context"
	"errors"
	"log"
	"slices"
	"time"

	"github.com/EMLarco/Ludivo/apps/game-service/internal/store"
	"go.opentelemetry.io/otel/trace"
)

var (
	ErrNotVoting = errors.New("no hay votación abierta")
	ErrBadVote   = errors.New("ese juego no está en la votación")
)

const (
	DefaultVoteDuration = 20 * time.Second
	minVote, maxVote    = 5 * time.Second, 120 * time.Second
)

// Tiebreak elige el juego más votado; empate (o sin votos) -> el primero en el orden de options.
// Determinista: options viene ordenado (Registry.Types) y no depende del orden de los mapas.
func Tiebreak(tally map[string]int, options []string) string {
	winner := ""
	for _, o := range options {
		if winner == "" || tally[o] > tally[winner] {
			winner = o
		}
	}
	return winner
}

// StartVote (docente): abre la votación entre los juegos registrados; se cierra sola al vencer el tiempo.
func (s *Service) StartVote(ctx context.Context, token, sessionID string, d time.Duration) error {
	meta, err := s.teacherRoom(ctx, token, sessionID)
	if err != nil {
		return err
	}
	if meta.Status != store.StatusLobby {
		return ErrStarted
	}
	if d == 0 {
		d = DefaultVoteDuration
	}
	d = min(max(d, minVote), maxVote)
	meta.Status, meta.VoteOptions, meta.VoteEndsAt = store.StatusVoting, s.Registry.Types(), s.now().Add(d).UnixMilli()
	if err := s.Store.SaveMeta(ctx, meta); err != nil {
		return err
	}
	s.broadcast(ctx, sessionID, "vote.started", map[string]any{"options": meta.VoteOptions, "endsAt": meta.VoteEndsAt, "tally": map[string]int{}})

	timerCtx, span := tracer.Start(context.Background(), "vote.timer", trace.WithLinks(trace.LinkFromContext(ctx)))
	go func() {
		defer span.End()
		time.Sleep(d)
		if err := s.closeVote(timerCtx, sessionID, ""); err != nil && !errors.Is(err, ErrNotVoting) {
			span.RecordError(err)
			log.Printf("votación %s: %v", sessionID, err)
		}
	}()
	return nil
}

// Vote: upsert del voto del jugador y tally en vivo para toda la sala.
func (s *Service) Vote(ctx context.Context, sessionID, playerID, gameType string) (map[string]int, error) {
	meta, err := s.Store.Meta(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if meta.Status != store.StatusVoting || s.now().UnixMilli() > meta.VoteEndsAt {
		return nil, ErrNotVoting
	}
	if !slices.Contains(meta.VoteOptions, gameType) {
		return nil, ErrBadVote
	}
	if err := s.Store.SetVote(ctx, sessionID, playerID, gameType); err != nil {
		return nil, err
	}
	tally, err := s.Store.Tally(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	s.broadcast(ctx, sessionID, "vote.tally", map[string]any{"tally": tally})
	return tally, nil
}

// FinishVote (docente): cierra ya. override != "" impone ese juego sobre el resultado.
func (s *Service) FinishVote(ctx context.Context, token, sessionID, override string) error {
	if _, err := s.teacherRoom(ctx, token, sessionID); err != nil {
		return err
	}
	return s.closeVote(ctx, sessionID, override)
}

func (s *Service) closeVote(ctx context.Context, sessionID, override string) error {
	meta, err := s.Store.Meta(ctx, sessionID)
	if err != nil {
		return err
	}
	if meta.Status != store.StatusVoting {
		return ErrNotVoting
	}
	if override != "" && !slices.Contains(meta.VoteOptions, override) {
		return ErrBadVote
	}
	if first, err := s.Store.TryCloseVote(ctx, sessionID); err != nil || !first {
		return errors.Join(ErrNotVoting, err)
	}
	tally, err := s.Store.Tally(ctx, sessionID)
	if err != nil {
		return err
	}
	sel := store.Selection{Mode: "VOTE", Tally: tally, Winner: Tiebreak(tally, meta.VoteOptions)}
	if override != "" && override != sel.Winner {
		sel.Winner, sel.Overridden = override, true
	}
	meta.Selection, meta.VoteEndsAt = &sel, 0
	if err := s.Store.SaveMeta(ctx, meta); err != nil {
		return err
	}
	s.broadcast(ctx, sessionID, "vote.finished", sel)
	return s.StartGame(ctx, sessionID, sel.Winner)
}

// teacherRoom valida que el token sea del docente dueño de la sala.
func (s *Service) teacherRoom(ctx context.Context, token, sessionID string) (store.Meta, error) {
	id, err := s.Auth.Validate(ctx, token)
	if err != nil {
		return store.Meta{}, err
	}
	meta, err := s.Store.Meta(ctx, sessionID)
	if err != nil {
		return store.Meta{}, err
	}
	if id.Role != "TEACHER" || id.Scope != "access" || id.ID != meta.TeacherID {
		return store.Meta{}, ErrForbidden
	}
	return meta, nil
}
