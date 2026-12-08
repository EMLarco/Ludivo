using Microsoft.Extensions.Http.Resilience;
using Polly;
using Prometheus;

namespace ResultsService;

public static class Resilience
{
    static readonly Gauge State = Metrics.CreateGauge("circuit_breaker_state", "0=closed 1=open 2=half_open", "name");

    /// <summary>
    /// Fallos de transporte (auth caído, timeouts) >= 50% en 10 s con al menos 3 llamadas abren el circuito 15 s.
    /// Un token inválido viaja como respuesta gRPC normal (HTTP 200 + trailers): no cuenta como fallo.
    /// </summary>
    public static void AuthBreaker(ResiliencePipelineBuilder<HttpResponseMessage> b)
    {
        State.WithLabels("auth-service").Set(0);
        b.AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
        {
            FailureRatio = 0.5, MinimumThroughput = 3, SamplingDuration = TimeSpan.FromSeconds(10),
            BreakDuration = TimeSpan.FromSeconds(15),
            OnOpened = _ => { State.WithLabels("auth-service").Set(1); return default; },
            OnHalfOpened = _ => { State.WithLabels("auth-service").Set(2); return default; },
            OnClosed = _ => { State.WithLabels("auth-service").Set(0); return default; },
        });
    }

    public const int MaxRetries = 3;

    /// <summary>null = DLQ; si no, espera antes de reencolar con x-retries+1. Un mensaje malformado no se reintenta.</summary>
    public static TimeSpan? RetryDelay(int retries, Exception e) =>
        e is FormatException or System.Text.Json.JsonException || retries >= MaxRetries
            ? null
            : TimeSpan.FromSeconds(Math.Pow(2, retries));
}
