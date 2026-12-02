using Google.Protobuf;
using Microsoft.AspNetCore.Mvc.Testing;
using Results.V1;
using Xunit;

public class HealthTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task HealthReturnsOk()
    {
        var body = await factory.CreateClient().GetStringAsync("/health");
        Assert.Contains("\"status\":\"ok\"", body);
    }

    [Fact]
    public async Task MetricsAreExposed()
    {
        var res = await factory.CreateClient().GetAsync("/metrics");
        Assert.True(res.IsSuccessStatusCode);
    }

    [Fact]
    public void GeneratedStubsRoundTrip()
    {
        var req = new SaveReportRequest { SessionId = "s1", GameType = "SANDBOX" };
        Assert.Equal(req, SaveReportRequest.Parser.ParseFrom(req.ToByteArray()));
    }
}
