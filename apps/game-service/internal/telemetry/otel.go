// Package telemetry configura OpenTelemetry -> Jaeger (OTLP/gRPC).
// Endpoint y nombre salen de OTEL_EXPORTER_OTLP_ENDPOINT y OTEL_SERVICE_NAME.
package telemetry

import (
	"context"
	"os"

	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracegrpc"
	"go.opentelemetry.io/otel/propagation"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
)

// Setup instala el TracerProvider global y devuelve su función de apagado.
func Setup(ctx context.Context) (func(context.Context) error, error) {
	if os.Getenv("OTEL_SERVICE_NAME") == "" {
		os.Setenv("OTEL_SERVICE_NAME", "game-service")
	}
	opts := []sdktrace.TracerProviderOption{sdktrace.WithResource(resource.Default())}
	// Sin endpoint (tests/local) no se exporta, pero el código instrumentado funciona igual.
	if os.Getenv("OTEL_EXPORTER_OTLP_ENDPOINT") != "" {
		exp, err := otlptracegrpc.New(ctx) // el endpoint http:// implica conexión sin TLS
		if err != nil {
			return nil, err
		}
		opts = append(opts, sdktrace.WithBatcher(exp))
	}
	tp := sdktrace.NewTracerProvider(opts...)
	otel.SetTracerProvider(tp)
	otel.SetTextMapPropagator(propagation.NewCompositeTextMapPropagator(propagation.TraceContext{}, propagation.Baggage{}))
	return tp.Shutdown, nil
}
