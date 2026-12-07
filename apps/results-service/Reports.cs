using System.Text.Json;
using Npgsql;
using Results.V1;

namespace ResultsService;

public record PlayerHistory(string SessionId, string GameType, string Topic, int Score, int Rank, double Accuracy,
    int CoinsAwarded, bool CoinsPersisted, DateTime CreatedAt);
public record TeacherHistory(string SessionId, string GameType, string Topic, int PlayerCount, DateTime CreatedAt);
public record ReportDetail(string SessionId, string TeacherId, string GameType, JsonElement Selection, JsonElement Summary,
    DateTime CreatedAt, List<PlayerReportRow> Players);
public record PlayerReportRow(string PlayerId, string DisplayName, int Score, double Accuracy, int CoinsAwarded,
    bool CoinsPersisted, JsonElement Stats);

public interface IReportStore
{
    /// <summary>Idempotente por session_id: una partida genera un único reporte.</summary>
    Task<string> Save(SaveReportRequest req, CancellationToken ct = default);
    Task<List<PlayerHistory>> PlayerHistory(string playerId, CancellationToken ct = default);
    Task<List<TeacherHistory>> TeacherHistory(string teacherId, CancellationToken ct = default);
    Task<ReportDetail?> Report(string sessionId, CancellationToken ct = default);
}

public class PgReportStore(NpgsqlDataSource db) : IReportStore
{
    const string Schema = """
        CREATE TABLE IF NOT EXISTS reports (
          id                UUID PRIMARY KEY,
          session_id        TEXT NOT NULL UNIQUE,
          teacher_id        TEXT NOT NULL,
          game_type         TEXT NOT NULL,
          selection_summary JSONB NOT NULL,
          summary           JSONB NOT NULL,
          created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_reports_teacher ON reports (teacher_id);
        CREATE TABLE IF NOT EXISTS player_reports (
          report_id         UUID NOT NULL REFERENCES reports (id),
          player_id         TEXT NOT NULL,
          display_name_used TEXT NOT NULL,
          score             INT NOT NULL,
          accuracy          DOUBLE PRECISION NOT NULL,
          coins_awarded     INT NOT NULL,
          coins_persisted   BOOLEAN NOT NULL,
          stats             JSONB NOT NULL,
          PRIMARY KEY (report_id, player_id)
        );
        CREATE INDEX IF NOT EXISTS idx_player_reports_player ON player_reports (player_id);
        """;

    public async Task Migrate(CancellationToken ct = default)
    {
        await using var cmd = db.CreateCommand(Schema);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    static string Json(string s) => string.IsNullOrWhiteSpace(s) ? "{}" : s;

    public async Task<string> Save(SaveReportRequest req, CancellationToken ct = default)
    {
        await using var conn = await db.OpenConnectionAsync(ct);
        await using var tx = await conn.BeginTransactionAsync(ct);
        var id = Guid.NewGuid();
        await using (var ins = new NpgsqlCommand("""
            INSERT INTO reports (id, session_id, teacher_id, game_type, selection_summary, summary)
            VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb) ON CONFLICT (session_id) DO NOTHING
            """, conn, tx))
        {
            ins.Parameters.AddWithValue(id);
            ins.Parameters.AddWithValue(req.SessionId);
            ins.Parameters.AddWithValue(req.TeacherId);
            ins.Parameters.AddWithValue(req.GameType);
            ins.Parameters.AddWithValue(Json(req.SelectionSummaryJson));
            ins.Parameters.AddWithValue(Json(req.SummaryJson));
            if (await ins.ExecuteNonQueryAsync(ct) == 0)
            {
                await using var existing = new NpgsqlCommand("SELECT id FROM reports WHERE session_id = $1", conn, tx);
                existing.Parameters.AddWithValue(req.SessionId);
                return ((Guid)(await existing.ExecuteScalarAsync(ct))!).ToString(); // mensaje repetido: no duplica
            }
        }
        foreach (var p in req.PlayerReports)
        {
            await using var cmd = new NpgsqlCommand("""
                INSERT INTO player_reports (report_id, player_id, display_name_used, score, accuracy, coins_awarded, coins_persisted, stats)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
                """, conn, tx);
            cmd.Parameters.AddWithValue(id);
            cmd.Parameters.AddWithValue(p.PlayerId);
            cmd.Parameters.AddWithValue(p.DisplayNameUsed);
            cmd.Parameters.AddWithValue(p.Score);
            cmd.Parameters.AddWithValue(p.Accuracy);
            cmd.Parameters.AddWithValue(p.CoinsAwarded);
            cmd.Parameters.AddWithValue(p.CoinsPersisted);
            cmd.Parameters.AddWithValue(Json(p.GameSpecificStatsJson));
            await cmd.ExecuteNonQueryAsync(ct);
        }
        await tx.CommitAsync(ct);
        return id.ToString();
    }

    public async Task<List<PlayerHistory>> PlayerHistory(string playerId, CancellationToken ct = default)
    {
        await using var cmd = db.CreateCommand("""
            SELECT r.session_id, r.game_type, coalesce(r.summary->>'topic', ''), p.score,
                   coalesce((p.stats->>'rank')::int, 0), p.accuracy, p.coins_awarded, p.coins_persisted, r.created_at
            FROM player_reports p JOIN reports r ON r.id = p.report_id
            WHERE p.player_id = $1 ORDER BY r.created_at DESC LIMIT 50
            """);
        cmd.Parameters.AddWithValue(playerId);
        var list = new List<PlayerHistory>();
        await using var rd = await cmd.ExecuteReaderAsync(ct);
        while (await rd.ReadAsync(ct))
            list.Add(new(rd.GetString(0), rd.GetString(1), rd.GetString(2), rd.GetInt32(3), rd.GetInt32(4),
                rd.GetDouble(5), rd.GetInt32(6), rd.GetBoolean(7), rd.GetDateTime(8)));
        return list;
    }

    public async Task<List<TeacherHistory>> TeacherHistory(string teacherId, CancellationToken ct = default)
    {
        await using var cmd = db.CreateCommand("""
            SELECT r.session_id, r.game_type, coalesce(r.summary->>'topic', ''),
                   (SELECT count(*)::int FROM player_reports p WHERE p.report_id = r.id), r.created_at
            FROM reports r WHERE r.teacher_id = $1 ORDER BY r.created_at DESC LIMIT 50
            """);
        cmd.Parameters.AddWithValue(teacherId);
        var list = new List<TeacherHistory>();
        await using var rd = await cmd.ExecuteReaderAsync(ct);
        while (await rd.ReadAsync(ct))
            list.Add(new(rd.GetString(0), rd.GetString(1), rd.GetString(2), rd.GetInt32(3), rd.GetDateTime(4)));
        return list;
    }

    public async Task<ReportDetail?> Report(string sessionId, CancellationToken ct = default)
    {
        await using var cmd = db.CreateCommand("""
            SELECT r.session_id, r.teacher_id, r.game_type, r.selection_summary::text, r.summary::text, r.created_at,
                   p.player_id, p.display_name_used, p.score, p.accuracy, p.coins_awarded, p.coins_persisted, p.stats::text
            FROM reports r LEFT JOIN player_reports p ON p.report_id = r.id
            WHERE r.session_id = $1 ORDER BY p.score DESC
            """);
        cmd.Parameters.AddWithValue(sessionId);
        ReportDetail? report = null;
        await using var rd = await cmd.ExecuteReaderAsync(ct);
        while (await rd.ReadAsync(ct))
        {
            report ??= new(rd.GetString(0), rd.GetString(1), rd.GetString(2), JsonDocument.Parse(rd.GetString(3)).RootElement,
                JsonDocument.Parse(rd.GetString(4)).RootElement, rd.GetDateTime(5), []);
            if (!rd.IsDBNull(6))
                report.Players.Add(new(rd.GetString(6), rd.GetString(7), rd.GetInt32(8), rd.GetDouble(9), rd.GetInt32(10),
                    rd.GetBoolean(11), JsonDocument.Parse(rd.GetString(12)).RootElement));
        }
        return report;
    }

    /// <summary>DATABASE_URL viene en formato URI (postgresql://u:p@host:5432/db); Npgsql quiere clave=valor.</summary>
    public static string ConnectionString(string url)
    {
        var u = new Uri(url);
        var userInfo = u.UserInfo.Split(':', 2);
        return new NpgsqlConnectionStringBuilder
        {
            Host = u.Host, Port = u.Port > 0 ? u.Port : 5432, Database = u.AbsolutePath.TrimStart('/'),
            Username = Uri.UnescapeDataString(userInfo[0]),
            Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : null,
        }.ConnectionString;
    }
}
