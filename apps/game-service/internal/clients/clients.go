// Package clients habla gRPC con auth-, question- y profile-service.
// Las interfaces permiten sustituirlos por fakes en tests.
package clients

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	authv1 "github.com/EMLarco/Ludivo/apps/game-service/gen/auth/v1"
	profilev1 "github.com/EMLarco/Ludivo/apps/game-service/gen/profile/v1"
	questionv1 "github.com/EMLarco/Ludivo/apps/game-service/gen/question/v1"
	"github.com/EMLarco/Ludivo/apps/game-service/internal/modules"
	"github.com/sony/gobreaker/v2"
	"go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/status"
)

var (
	ErrUnauthorized = errors.New("token inválido")
	ErrNotFound     = errors.New("no encontrado")
	ErrUnavailable  = errors.New("dependencia no disponible") // gRPC caído o lento -> 503
)

// Identity es el dueño de un token. Role: TEACHER | STUDENT | GUEST.
type Identity struct {
	ID, Name, Role, Scope string
}

type SessionInfo struct {
	ID, TeacherID, Topic, JoinCode string
	QuestionCount                  int
}

type Avatar struct {
	Color     string `json:"color"`
	Hat       string `json:"hat"`
	Glasses   string `json:"glasses"`
	Accessory string `json:"accessory"`
}

type Auth interface {
	Validate(ctx context.Context, token string) (Identity, error)
}

type Questions interface {
	SessionByCode(ctx context.Context, joinCode string) (SessionInfo, error)
	Questions(ctx context.Context, sessionID string) ([]modules.Question, error)
}

type Profiles interface {
	Avatar(ctx context.Context, userID string) (Avatar, error)
}

type GRPC struct {
	auth     authv1.AuthServiceClient
	question questionv1.QuestionServiceClient
	profile  profilev1.ProfileServiceClient
	conns    []*grpc.ClientConn
	// Un breaker por destino: si question-service cae, auth y profile siguen respondiendo.
	authCB, questionCB, profileCB *gobreaker.CircuitBreaker[any]
}

// Dial no conecta todavía (grpc.NewClient es perezoso): el servicio arranca aunque un destino esté caído.
func Dial(authAddr, questionAddr, profileAddr string) (*GRPC, error) {
	g := &GRPC{authCB: newBreaker("auth-service"), questionCB: newBreaker("question-service"), profileCB: newBreaker("profile-service")}
	for _, addr := range []string{authAddr, questionAddr, profileAddr} {
		c, err := grpc.NewClient(addr,
			grpc.WithTransportCredentials(insecure.NewCredentials()),
			grpc.WithStatsHandler(otelgrpc.NewClientHandler())) // propaga la traza a Java/Python/Node
		if err != nil {
			g.Close()
			return nil, err
		}
		g.conns = append(g.conns, c)
	}
	g.auth = authv1.NewAuthServiceClient(g.conns[0])
	g.question = questionv1.NewQuestionServiceClient(g.conns[1])
	g.profile = profilev1.NewProfileServiceClient(g.conns[2])
	return g, nil
}

func (g *GRPC) Close() {
	for _, c := range g.conns {
		_ = c.Close()
	}
}

func (g *GRPC) Validate(ctx context.Context, token string) (Identity, error) {
	return guard(g.authCB, func() (Identity, error) { return g.validate(ctx, token) })
}

func (g *GRPC) validate(ctx context.Context, token string) (Identity, error) {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	res, err := g.auth.ValidateToken(ctx, &authv1.ValidateTokenRequest{Token: token})
	if err != nil {
		return Identity{}, fmt.Errorf("%w: auth-service: %v", ErrUnavailable, err)
	}
	if !res.GetValid() {
		return Identity{}, fmt.Errorf("%w: %s", ErrUnauthorized, res.GetErrorCode())
	}
	u := res.GetUser()
	return Identity{ID: u.GetId(), Name: u.GetFullName(), Role: strings.TrimPrefix(u.GetRole().String(), "ROLE_"), Scope: res.GetScope()}, nil
}

func (g *GRPC) SessionByCode(ctx context.Context, joinCode string) (SessionInfo, error) {
	return guard(g.questionCB, func() (SessionInfo, error) { return g.sessionByCode(ctx, joinCode) })
}

func (g *GRPC) sessionByCode(ctx context.Context, joinCode string) (SessionInfo, error) {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	res, err := g.question.GetSessionByJoinCode(ctx, &questionv1.GetSessionByJoinCodeRequest{JoinCode: joinCode})
	if status.Code(err) == codes.NotFound {
		return SessionInfo{}, ErrNotFound
	}
	if err != nil {
		return SessionInfo{}, fmt.Errorf("%w: question-service: %v", ErrUnavailable, err)
	}
	s := res.GetSession()
	return SessionInfo{ID: s.GetId(), TeacherID: s.GetTeacherId(), Topic: s.GetTopic(), JoinCode: s.GetJoinCode(),
		QuestionCount: int(s.GetQuestionCount())}, nil
}

func (g *GRPC) Questions(ctx context.Context, sessionID string) ([]modules.Question, error) {
	return guard(g.questionCB, func() ([]modules.Question, error) { return g.questions(ctx, sessionID) })
}

func (g *GRPC) questions(ctx context.Context, sessionID string) ([]modules.Question, error) {
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	res, err := g.question.GetQuestions(ctx, &questionv1.GetQuestionsRequest{SessionId: sessionID})
	if status.Code(err) == codes.NotFound {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("%w: question-service: %v", ErrUnavailable, err)
	}
	out := make([]modules.Question, 0, len(res.GetQuestions()))
	for _, q := range res.GetQuestions() {
		out = append(out, modules.Question{ID: q.GetId(), Text: q.GetText(), Options: q.GetOptions(),
			CorrectIndex: int(q.GetCorrectIndex()), TimeLimit: time.Duration(q.GetTimeLimitSeconds()) * time.Second})
	}
	return out, nil
}

// Avatar tiene timeout corto: si profile-service no responde, quien llama usa un avatar por defecto.
func (g *GRPC) Avatar(ctx context.Context, userID string) (Avatar, error) {
	return guard(g.profileCB, func() (Avatar, error) { return g.avatar(ctx, userID) })
}

func (g *GRPC) avatar(ctx context.Context, userID string) (Avatar, error) {
	ctx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()
	res, err := g.profile.GetProfile(ctx, &profilev1.GetProfileRequest{UserId: userID})
	if err != nil {
		return Avatar{}, fmt.Errorf("%w: profile-service: %v", ErrUnavailable, err)
	}
	a := res.GetProfile().GetAvatar()
	return Avatar{Color: a.GetColor(), Hat: a.GetHat(), Glasses: a.GetGlasses(), Accessory: a.GetAccessory()}, nil
}
