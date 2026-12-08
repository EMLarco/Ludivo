package clients

import (
	"errors"
	"strings"
	"testing"

	"github.com/prometheus/client_golang/prometheus/testutil"
	"github.com/sony/gobreaker/v2"
)

func TestBreakerOpensOnUnavailableOnly(t *testing.T) {
	cb := newBreaker("test")
	calls := 0
	notFound := func() (int, error) { calls++; return 0, ErrNotFound }
	down := func() (int, error) { calls++; return 0, ErrUnavailable }

	for i := 0; i < 5; i++ {
		_, _ = guard(cb, notFound) // respuestas válidas del servicio: no abren
	}
	if cb.State() != gobreaker.StateClosed {
		t.Fatalf("NotFound abrió el circuito")
	}
	for i := 0; i < 3; i++ {
		_, _ = guard(cb, down)
	}
	if cb.State() != gobreaker.StateOpen {
		t.Fatalf("estado tras 3 caídas: %v", cb.State())
	}
	if g := testutil.ToFloat64(breakerState.WithLabelValues("test")); g != 1 { // 1=open, igual que los demás servicios
		t.Fatalf("circuit_breaker_state=%v, quiero 1", g)
	}
	before := calls
	_, err := guard(cb, down)
	if !errors.Is(err, ErrUnavailable) || !strings.Contains(err.Error(), "abierto") || calls != before {
		t.Fatalf("con el circuito abierto no debe llamar: err=%v calls=%d", err, calls-before)
	}
	if v, err := guard(newBreaker("ok"), func() (string, error) { return "hola", nil }); v != "hola" || err != nil {
		t.Fatalf("camino feliz: %q %v", v, err)
	}
}
