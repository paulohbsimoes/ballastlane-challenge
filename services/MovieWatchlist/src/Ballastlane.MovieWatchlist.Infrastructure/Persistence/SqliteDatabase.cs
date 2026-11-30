using Microsoft.Data.Sqlite;

namespace Ballastlane.MovieWatchlist.Infrastructure.Persistence;

public sealed class SqliteDatabase
{
    private readonly string connectionString;
    private const string LegacyWatchlistEntriesV1Sql = """
        CREATE TABLE WatchlistEntries (
            Id TEXT PRIMARY KEY NOT NULL,
            OwnerId TEXT NOT NULL,
            Title TEXT NOT NULL,
            Status TEXT NOT NULL CHECK (Status IN ('planned', 'watched')),
            ImdbId TEXT,
            CreatedAt TEXT NOT NULL
        )
        """;

    private static readonly string[] WatchlistEntriesV1ToV2Migrations =
    [
        "ALTER TABLE WatchlistEntries ADD COLUMN Year INTEGER CHECK (Year IS NULL OR (Year >= 1888 AND Year <= 2100))",
        "ALTER TABLE WatchlistEntries ADD COLUMN Director TEXT",
        "ALTER TABLE WatchlistEntries ADD COLUMN PosterUrl TEXT"
    ];

    private static readonly (string Name, string Sql)[] Schema =
    [
        ("WatchlistEntries", """
            CREATE TABLE WatchlistEntries (
                Id TEXT PRIMARY KEY NOT NULL,
                OwnerId TEXT NOT NULL,
                Title TEXT NOT NULL,
                Status TEXT NOT NULL CHECK (Status IN ('planned', 'watched')),
                ImdbId TEXT,
                CreatedAt TEXT NOT NULL,
                Year INTEGER CHECK (Year IS NULL OR (Year >= 1888 AND Year <= 2100)),
                Director TEXT,
                PosterUrl TEXT
            )
            """),
        ("IX_WatchlistEntries_Owner_Created_Id", "CREATE INDEX IX_WatchlistEntries_Owner_Created_Id ON WatchlistEntries(OwnerId, CreatedAt, Id)"),
        ("UX_WatchlistEntries_Owner_Imdb", "CREATE UNIQUE INDEX UX_WatchlistEntries_Owner_Imdb ON WatchlistEntries(OwnerId, ImdbId) WHERE ImdbId IS NOT NULL")
    ];

    public SqliteDatabase(string connectionString)
    {
        SqliteConnectionStringBuilder settings;
        try { settings = new(connectionString); }
        catch (ArgumentException) { throw new InvalidOperationException("ConnectionStrings:AppDb must be a valid SQLite connection string."); }
        if (string.IsNullOrWhiteSpace(settings.DataSource) || settings.DataSource == ":memory:" ||
            settings.DataSource.StartsWith("file:", StringComparison.OrdinalIgnoreCase) || settings.Mode == SqliteOpenMode.Memory)
            throw new InvalidOperationException("ConnectionStrings:AppDb must specify a separate on-disk MovieWatchlist database.");
        this.connectionString = settings.ToString();
    }

    public async Task InitializeAsync(CancellationToken cancellationToken = default)
    {
        await using var connection = await OpenAsync(cancellationToken);
        using var transaction = connection.BeginTransaction();
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = "SELECT COUNT(*) FROM sqlite_schema WHERE name = 'Users' COLLATE NOCASE";
        if (Convert.ToInt64(await command.ExecuteScalarAsync(cancellationToken)) != 0)
            throw new InvalidOperationException("MovieWatchlist requires a separate database from Auth.");
        foreach (var (name, sql) in Schema)
        {
            command.CommandText = "SELECT sql FROM sqlite_schema WHERE name = $name COLLATE NOCASE";
            command.Parameters.Clear();
            command.Parameters.AddWithValue("$name", name);
            var existing = await command.ExecuteScalarAsync(cancellationToken);
            if (existing is not null)
            {
                if (existing is string definition && Normalize(definition) == Normalize(sql))
                    continue;

                if (name == "WatchlistEntries" && existing is string legacyDefinition && Normalize(legacyDefinition) == Normalize(LegacyWatchlistEntriesV1Sql))
                {
                    foreach (var migration in WatchlistEntriesV1ToV2Migrations)
                    {
                        command.Parameters.Clear();
                        command.CommandText = migration;
                        await command.ExecuteNonQueryAsync(cancellationToken);
                    }
                    continue;
                }

                throw new InvalidOperationException($"MovieWatchlist database schema is incompatible at {name}.");
            }
            command.Parameters.Clear();
            command.CommandText = sql;
            await command.ExecuteNonQueryAsync(cancellationToken);
        }
        await transaction.CommitAsync(cancellationToken);
    }

    public async Task<SqliteConnection> OpenAsync(CancellationToken cancellationToken)
    {
        var connection = new SqliteConnection(connectionString);
        try
        {
            await connection.OpenAsync(cancellationToken);
            return connection;
        }
        catch
        {
            await connection.DisposeAsync();
            throw;
        }
    }

    private static string Normalize(string sql) =>
        string.Join(' ', sql.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
            .Replace(" ,", ",", StringComparison.Ordinal)
            .Replace("( ", "(", StringComparison.Ordinal)
            .Replace(" )", ")", StringComparison.Ordinal);
}
