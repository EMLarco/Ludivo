using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Grpc.Core;
using OpenTelemetry;
using OpenTelemetry.Context.Propagation;
using RabbitMQ.Client;
using RabbitMQ.Client.Events;
using Results.V1;

namespace ResultsService;

/// <summary>Evento game.finished que publica game-service (Go). Ver internal/game/engine.go.</summary>
public static class GameFinished
{
    static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    public static SaveReportRequest ToRequest(string json)
    {
        var ev = JsonDocument.Parse(json).RootElement;
        string Str(JsonElement e, string name) => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
        int Int(JsonElement e, string name) => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetInt32() : 0;

        var sessionId = Str(ev, "sessionId");
        if (sessionId == "") throw new FormatException("game.finished sin sessionId");
        var players = ev.TryGetProperty("players", out var ps) && ps.ValueKind == JsonValueKind.Array ? ps.EnumerateArray().ToList() : [];
        var req = new SaveReportRequest
        {
            SessionId = sessionId,
            TeacherId = Str(ev, "teacherId"),
            GameType = Str(ev, "gameType"),
            SelectionSummaryJson = ev.TryGetProperty("selection", out var sel) ? sel.GetRawText() : """{"mode":"TEACHER_CHOICE"}""",
            SummaryJson = JsonSerializer.Serialize(new
            {
                topic = Str(ev, "topic"), questionCount = Int(ev, "questionCount"), finishedAt = Str(ev, "finishedAt"),
                playerCount = players.Count,
            }, Web),
        };
        foreach (var p in players)
        {
            var role = Str(p, "role");
            req.PlayerReports.Add(new PlayerReport
            {
                PlayerId = Str(p, "playerId"),
                DisplayNameUsed = Str(p, "displayName"),
                Score = Int(p, "score"),
                Accuracy = p.TryGetProperty("accuracy", out var a) && a.ValueKind == JsonValueKind.Number ? a.GetDouble() : 0,
                CoinsAwarded = Int(p, "coins"),
                CoinsPersisted = role != "GUEST", // el invitado las conserva solo si migra a estudiante
                GameSpecificStatsJson = JsonSerializer.Serialize(new { rank = Int(p, "rank"), correct = Int(p, "correct"), role }, Web),
            });
        }
        return req;
    }
}

/// <summary>Consume game.finished.results. Fallo -> nack sin requeue -> game.finished.results.dlq.</summary>
public class GameFinishedConsumer(IReportStore store, ILogger<GameFinishedConsumer> log) : BackgroundService
{
    public const string Queue = "game.finished.results";
    public static readonly ActivitySource Source = new("results-service");

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        var factory = new ConnectionFactory { Uri = new Uri(Environment.GetEnvironmentVariable("RABBITMQ_URL")!) };
        while (!stop.IsCancellationRequested)
        {
            try
            {
                await using var conn = await factory.CreateConnectionAsync(stop);
                // confirms: el reencolado de un reintento no se da por hecho hasta que el broker lo acepta
                await using var ch = await conn.CreateChannelAsync(new CreateChannelOptions(true, true), stop);
                await ch.BasicQosAsync(0, 10, false, stop);
                var consumer = new AsyncEventingBasicConsumer(ch);
                consumer.ReceivedAsync += (_, msg) => Handle(ch, msg, stop);
                await ch.BasicConsumeAsync(Queue, autoAck: false, consumer, stop);
                log.LogInformation("consumiendo {Queue}", Queue);
                var closed = new TaskCompletionSource();
                conn.ConnectionShutdownAsync += (_, _) => { closed.TrySetResult(); return Task.CompletedTask; };
                await closed.Task.WaitAsync(stop);
            }
            catch (OperationCanceledException) when (stop.IsCancellationRequested) { return; }
            catch (Exception e) { log.LogWarning("RabbitMQ no disponible: {Error}", e.Message); }
            await Task.Delay(5000, stop).ContinueWith(_ => { });
        }
    }

    async Task Handle(IChannel ch, BasicDeliverEventArgs msg, CancellationToken ct)
    {
        // Continúa la traza de game-service (traceparent en los headers AMQP).
        var parent = Propagators.DefaultTextMapPropagator.Extract(default, msg.BasicProperties.Headers,
            (h, key) => h?.TryGetValue(key, out var v) == true && v is byte[] b ? [Encoding.UTF8.GetString(b)] : []);
        Baggage.Current = parent.Baggage;
        using var activity = Source.StartActivity($"{Queue} process", ActivityKind.Consumer, parent.ActivityContext);
        try
        {
            var id = await store.Save(GameFinished.ToRequest(Encoding.UTF8.GetString(msg.Body.Span)), ct);
            activity?.SetTag("report.id", id);
            await ch.BasicAckAsync(msg.DeliveryTag, false, ct);
        }
        catch (Exception e)
        {
            activity?.SetStatus(ActivityStatusCode.Error, e.Message);
            var retries = msg.BasicProperties.Headers?.TryGetValue("x-retries", out var r) == true ? Convert.ToInt32(r) : 0;
            if (Resilience.RetryDelay(retries, e) is not { } delay)
            {
                log.LogError("game.finished {Id} -> DLQ tras {Retries} reintentos: {Error}", msg.BasicProperties.MessageId, retries, e.Message);
                await ch.BasicNackAsync(msg.DeliveryTag, false, requeue: false, ct);
                return;
            }
            log.LogWarning("game.finished {Id} falló (intento {N}): {Error}", msg.BasicProperties.MessageId, retries + 1, e.Message);
            await Task.Delay(delay, ct);
            var props = new BasicProperties(msg.BasicProperties)
            {
                Headers = new Dictionary<string, object?>(msg.BasicProperties.Headers ?? new Dictionary<string, object?>()) { ["x-retries"] = retries + 1 },
            };
            await ch.BasicPublishAsync("", Queue, true, props, msg.Body, ct);
            await ch.BasicAckAsync(msg.DeliveryTag, false, ct);
        }
    }
}

/// <summary>gRPC SaveReport (mismo camino que el consumer).</summary>
public class ResultsGrpc(IReportStore store) : Results.V1.ResultsService.ResultsServiceBase
{
    public override async Task<SaveReportResponse> SaveReport(SaveReportRequest req, ServerCallContext ctx)
    {
        if (string.IsNullOrEmpty(req.SessionId)) throw new RpcException(new Status(StatusCode.InvalidArgument, "session_id requerido"));
        return new SaveReportResponse { ReportId = await store.Save(req, ctx.CancellationToken) };
    }
}
