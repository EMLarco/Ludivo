using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using Auth.V1;
using Grpc.Core;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Results.V1;
using ResultsService;
using Xunit;

class FakeAuth : AuthService.AuthServiceClient
{
    public static readonly Dictionary<string, User> Tokens = new()
    {
        ["profe"] = new User { Id = "t1", FullName = "Profe", Role = Role.Teacher },
        ["ana"] = new User { Id = "p1", FullName = "Ana", Role = Role.Student },
    };

    public override AsyncUnaryCall<ValidateTokenResponse> ValidateTokenAsync(ValidateTokenRequest req, Metadata? headers = null,
        DateTime? deadline = null, CancellationToken ct = default)
    {
        var res = Tokens.TryGetValue(req.Token, out var u)
            ? new ValidateTokenResponse { Valid = true, User = u, Scope = "access" }
            : new ValidateTokenResponse { Valid = false, ErrorCode = "TOKEN_INVALID" };
        return new AsyncUnaryCall<ValidateTokenResponse>(Task.FromResult(res), Task.FromResult(new Metadata()),
            () => Status.DefaultSuccess, () => [], () => { });
    }
}

class MemoryStore : IReportStore
{
    public readonly Dictionary<string, SaveReportRequest> Reports = [];

    public Task<string> Save(SaveReportRequest req, CancellationToken ct = default)
    {
        Reports.TryAdd(req.SessionId, req);
        return Task.FromResult("r-" + req.SessionId);
    }

    public Task<List<PlayerHistory>> PlayerHistory(string playerId, CancellationToken ct = default) =>
        Task.FromResult(Reports.Values.SelectMany(r => r.PlayerReports.Where(p => p.PlayerId == playerId)
            .Select(p => new PlayerHistory(r.SessionId, r.GameType, "", p.Score, 0, p.Accuracy, p.CoinsAwarded, p.CoinsPersisted, DateTime.UtcNow))).ToList());

    public Task<List<TeacherHistory>> TeacherHistory(string teacherId, CancellationToken ct = default) =>
        Task.FromResult(Reports.Values.Where(r => r.TeacherId == teacherId)
            .Select(r => new TeacherHistory(r.SessionId, r.GameType, "", r.PlayerReports.Count, DateTime.UtcNow)).ToList());

    public Task<ReportDetail?> Report(string sessionId, CancellationToken ct = default) =>
        Task.FromResult(Reports.TryGetValue(sessionId, out var r)
            ? new ReportDetail(r.SessionId, r.TeacherId, r.GameType, JsonDocument.Parse("{}").RootElement, JsonDocument.Parse("{}").RootElement, DateTime.UtcNow, [])
            : null);
}

public class ReportsTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    const string Event = """
        {"eventId":"s1","sessionId":"s1","teacherId":"t1","gameType":"SANDBOX","topic":"Volcanes","questionCount":3,
         "finishedAt":"2026-12-07T10:00:00Z","selection":{"mode":"VOTE","tally":{"SANDBOX":2},"overridden":false},
         "players":[{"rank":1,"playerId":"p1","displayName":"Ana","role":"STUDENT","score":30,"correct":3,"coins":40,"accuracy":1},
                    {"rank":2,"playerId":"g1","displayName":"Beto","role":"GUEST","score":0,"correct":0,"coins":5,"accuracy":0}]}
        """;

    [Fact]
    public void MapsGameFinishedEventToSaveReport()
    {
        var req = GameFinished.ToRequest(Event);
        Assert.Equal(("s1", "t1", "SANDBOX"), (req.SessionId, req.TeacherId, req.GameType));
        Assert.Contains("\"VOTE\"", req.SelectionSummaryJson);
        Assert.Equal("Volcanes", JsonDocument.Parse(req.SummaryJson).RootElement.GetProperty("topic").GetString());
        Assert.Equal(2, req.PlayerReports.Count);
        Assert.True(req.PlayerReports[0].CoinsPersisted);
        Assert.False(req.PlayerReports[1].CoinsPersisted); // invitado
        Assert.Equal(1, JsonDocument.Parse(req.PlayerReports[0].GameSpecificStatsJson).RootElement.GetProperty("rank").GetInt32());
        Assert.Throws<FormatException>(() => GameFinished.ToRequest("{}"));
    }

    HttpClient Client(MemoryStore store, string? token)
    {
        var c = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s =>
        {
            s.AddSingleton<IReportStore>(store);
            s.AddSingleton<AuthService.AuthServiceClient>(new FakeAuth());
        })).CreateClient();
        if (token is not null) c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return c;
    }

    [Fact]
    public async Task HistoryRequiresValidToken()
    {
        var store = new MemoryStore();
        Assert.Equal(HttpStatusCode.Unauthorized, (await Client(store, null).GetAsync("/api/results/history")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Client(store, "nope").GetAsync("/api/results/history")).StatusCode);
    }

    [Fact]
    public async Task TeacherAndStudentSeeTheirOwnHistory()
    {
        var store = new MemoryStore();
        await store.Save(GameFinished.ToRequest(Event));
        var teacher = await Client(store, "profe").GetStringAsync("/api/results/history");
        Assert.Contains("\"playerCount\":2", teacher);
        var student = await Client(store, "ana").GetStringAsync("/api/results/history");
        Assert.Contains("\"coinsAwarded\":40", student);
        Assert.Equal(HttpStatusCode.OK, (await Client(store, "profe").GetAsync("/api/results/reports/s1")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Client(store, "ana").GetAsync("/api/results/reports/s1")).StatusCode);
    }
}

public class ResilienceTests
{
    [Fact]
    public void RetriesWithBackoffThenDeadLetters()
    {
        Assert.Equal(TimeSpan.FromSeconds(1), Resilience.RetryDelay(0, new InvalidOperationException()));
        Assert.Equal(TimeSpan.FromSeconds(4), Resilience.RetryDelay(2, new InvalidOperationException()));
        Assert.Null(Resilience.RetryDelay(Resilience.MaxRetries, new InvalidOperationException()));
        Assert.Null(Resilience.RetryDelay(0, new FormatException())); // malformado: directo a la DLQ
    }

    [Fact]
    public async Task AuthBreakerOpensWhenAuthIsDown()
    {
        var pipeline = new Polly.ResiliencePipelineBuilder<HttpResponseMessage>();
        Resilience.AuthBreaker(pipeline);
        var p = pipeline.Build();
        var calls = 0;
        for (var i = 0; i < 3; i++) // MinimumThroughput = 3
            await Assert.ThrowsAsync<HttpRequestException>(async () =>
                await p.ExecuteAsync<HttpResponseMessage>(_ => { calls++; throw new HttpRequestException("connection refused"); }));
        await Assert.ThrowsAnyAsync<Polly.CircuitBreaker.BrokenCircuitException>(async () =>
            await p.ExecuteAsync<HttpResponseMessage>(_ => { calls++; return ValueTask.FromResult(new HttpResponseMessage()); }));
        Assert.Equal(3, calls); // con el circuito abierto no se llamó
    }
}
