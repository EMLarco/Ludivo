package clients

import (
	"errors"
	"fmt"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"github.com/sony/gobreaker/v2"
)

var breakerState = promauto.NewGaugeVec(prometheus.GaugeOpts{
	Name: "circuit_breaker_state", Help: "0=closed 1=open 2=half_open",
}, []string{"name"})

// newBreaker: 3 fallos de disponibilidad seguidos abren el circuito 15 s; luego deja pasar 1 llamada de prueba.
// NotFound/Unauthorized son respuestas válidas del servicio: no cuentan como fallo.
func newBreaker(name string) *gobreaker.CircuitBreaker[any] {
	breakerState.WithLabelValues(name).Set(0)
	return gobreaker.NewCircuitBreaker[any](gobreaker.Settings{
		Name:         name,
		MaxRequests:  1,
		Timeout:      15 * time.Second,
		ReadyToTrip:  func(c gobreaker.Counts) bool { return c.ConsecutiveFailures >= 3 },
		IsSuccessful: func(err error) bool { return err == nil || !errors.Is(err, ErrUnavailable) },
		OnStateChange: func(name string, _, to gobreaker.State) {
			// misma escala que Node/Python/C# (gobreaker numera HalfOpen=1, Open=2)
			breakerState.WithLabelValues(name).Set([...]float64{gobreaker.StateClosed: 0, gobreaker.StateOpen: 1, gobreaker.StateHalfOpen: 2}[to])
		},
	})
}

// guard ejecuta fn tras el breaker; con el circuito abierto falla al instante con ErrUnavailable (-> 503).
func guard[T any](cb *gobreaker.CircuitBreaker[any], fn func() (T, error)) (T, error) {
	v, err := cb.Execute(func() (any, error) { return fn() })
	if errors.Is(err, gobreaker.ErrOpenState) || errors.Is(err, gobreaker.ErrTooManyRequests) {
		var zero T
		return zero, fmt.Errorf("%w: circuito %s abierto", ErrUnavailable, cb.Name())
	}
	t, _ := v.(T)
	return t, err
}
