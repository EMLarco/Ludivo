using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using Prometheus;

var builder = WebApplication.CreateBuilder(args);
var service = Environment.GetEnvironmentVariable("OTEL_SERVICE_NAME") ?? "results-service";

// OTel -> Jaeger. El exporter OTLP lee OTEL_EXPORTER_OTLP_ENDPOINT; el resource, OTEL_SERVICE_NAME.
var otel = builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService(service))
    .WithTracing(t => t.AddAspNetCoreInstrumentation());
if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("OTEL_EXPORTER_OTLP_ENDPOINT")))
    otel.WithTracing(t => t.AddOtlpExporter());

builder.WebHost.UseUrls($"http://0.0.0.0:{Environment.GetEnvironmentVariable("PORT") ?? "3004"}");

var app = builder.Build();
app.UseHttpMetrics();
app.MapGet("/health", () => new { status = "ok", service });
app.MapMetrics("/metrics");
app.Run();

public partial class Program; // expuesto para WebApplicationFactory en tests
