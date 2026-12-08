using Auth.V1;
using Grpc.Core;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Npgsql;
using Microsoft.Extensions.Http.Resilience;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using Prometheus;
using ResultsService;
using Http = Microsoft.AspNetCore.Http.Results;

var builder = WebApplication.CreateBuilder(args);
var service = Environment.GetEnvironmentVariable("OTEL_SERVICE_NAME") ?? "results-service";
string? Env(string k) => Environment.GetEnvironmentVariable(k);

// OTel -> Jaeger. El exporter OTLP lee OTEL_EXPORTER_OTLP_ENDPOINT; el resource, OTEL_SERVICE_NAME.
var otel = builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService(service))
    .WithTracing(t => t.AddAspNetCoreInstrumentation().AddHttpClientInstrumentation() // gRPC cliente va sobre HttpClient
        .AddSource(GameFinishedConsumer.Source.Name).AddNpgsql());
if (!string.IsNullOrEmpty(Env("OTEL_EXPORTER_OTLP_ENDPOINT")))
    otel.WithTracing(t => t.AddOtlpExporter());

// REST (HTTP/1.1) en PORT y gRPC (HTTP/2 sin TLS) en GRPC_PORT.
builder.WebHost.ConfigureKestrel(k =>
{
    k.ListenAnyIP(int.Parse(Env("PORT") ?? "3004"), o => o.Protocols = HttpProtocols.Http1);
    k.ListenAnyIP(int.Parse(Env("GRPC_PORT") ?? "50056"), o => o.Protocols = HttpProtocols.Http2);
});
builder.Services.AddGrpc();
builder.Services.AddGrpcClient<AuthService.AuthServiceClient>(o => o.Address = new Uri($"http://{Env("AUTH_GRPC_URL") ?? "auth-service:50051"}"))
    .AddResilienceHandler("auth", Resilience.AuthBreaker); // circuit breaker (Polly): auth caído -> 503 al instante
if (Env("DATABASE_URL") is { } dbUrl)
{
    builder.Services.AddSingleton(NpgsqlDataSource.Create(PgReportStore.ConnectionString(dbUrl)));
    builder.Services.AddSingleton<PgReportStore>();
    builder.Services.AddSingleton<IReportStore>(sp => sp.GetRequiredService<PgReportStore>());
}
if (Env("RABBITMQ_URL") is not null) builder.Services.AddHostedService<GameFinishedConsumer>();

var app = builder.Build();
if (app.Services.GetService<PgReportStore>() is { } pg) await pg.Migrate();

app.UseHttpMetrics();
app.MapGet("/health", () => new { status = "ok", service });
app.MapMetrics("/metrics");
app.MapGrpcService<ResultsGrpc>();

// Historial: el docente ve sus partidas; estudiante/invitado, las suyas.
app.MapGet("/api/results/history", async (HttpRequest req, [FromServices] AuthService.AuthServiceClient auth, [FromServices] IReportStore store) =>
{
    var (user, error) = await Identify(req, auth);
    if (user is null) return error!;
    return user.Role == Role.Teacher
        ? Http.Ok(await store.TeacherHistory(user.Id))
        : Http.Ok(await store.PlayerHistory(user.Id));
});

app.MapGet("/api/results/reports/{sessionId}", async (string sessionId, HttpRequest req, [FromServices] AuthService.AuthServiceClient auth, [FromServices] IReportStore store) =>
{
    var (user, error) = await Identify(req, auth);
    if (user is null) return error!;
    var report = await store.Report(sessionId);
    if (report is null) return Http.NotFound(new { error = "reporte no existe" });
    return report.TeacherId == user.Id ? Http.Ok(report) : Http.Json(new { error = "no es tu sesión" }, statusCode: 403);
});

app.Run();

static async Task<(User? user, IResult? error)> Identify(HttpRequest req, AuthService.AuthServiceClient auth)
{
    var header = req.Headers.Authorization.ToString();
    if (!header.StartsWith("Bearer ")) return (null, Http.Json(new { error = "falta Bearer token" }, statusCode: 401));
    try
    {
        var res = await auth.ValidateTokenAsync(new ValidateTokenRequest { Token = header[7..] }, deadline: DateTime.UtcNow.AddSeconds(2));
        return res.Valid ? (res.User, null) : (null, Http.Json(new { error = res.ErrorCode }, statusCode: 401));
    }
    catch (RpcException e)
    {
        return (null, Http.Json(new { error = $"auth-service no disponible: {e.StatusCode}" }, statusCode: 503));
    }
}

public partial class Program; // expuesto para WebApplicationFactory en tests
