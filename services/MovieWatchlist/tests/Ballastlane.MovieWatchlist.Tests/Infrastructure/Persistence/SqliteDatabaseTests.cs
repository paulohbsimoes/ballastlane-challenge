using Ballastlane.MovieWatchlist.Domain;
using Ballastlane.MovieWatchlist.Infrastructure;
using Ballastlane.MovieWatchlist.Infrastructure.Persistence;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Tests.Infrastructure.Persistence;

public sealed class SqliteDatabaseTests : IDisposable
{
    private readonly string path = Path.Combine(Path.GetTempPath(), $"watchlist-sql-{Guid.NewGuid():N}.db");
    private SqliteDatabase Database => new($"Data Source={path};Pooling=False");
    private SqliteWatchlistRepository Repository => new(Database);

    private static WatchlistEntry Entry(Guid owner, string? imdb = null, Guid? id = null, DateTimeOffset? time = null) =>
        WatchlistEntry.Create(id ?? Guid.NewGuid(), owner, "Film'; DROP TABLE WatchlistEntries;--", imdb, time ?? DateTimeOffset.UtcNow);

    [Fact]
    public async Task Initialization_is_repeatable_preserves_unrelated_tables_and_roundtrips_after_reopen()
    {
        await Execute("CREATE TABLE Notes (Value TEXT); INSERT INTO Notes VALUES ('keep');");
        await Database.InitializeAsync();
        await Database.InitializeAsync();
        var entry = Entry(Guid.NewGuid(), "tt1234567");
        Assert.True(await Repository.AddAsync(entry, default));
        var restored = Assert.Single(await Repository.ListAsync(entry.OwnerId, default));
        Assert.Equal(entry.Id, restored.Id);
        Assert.Equal(entry.Title, restored.Title);
        Assert.Equal(entry.Status, restored.Status);
        Assert.Equal(entry.ImdbId, restored.ImdbId);
        Assert.Equal(entry.CreatedAt, restored.CreatedAt);
        Assert.Equal("keep", await Scalar("SELECT Value FROM Notes"));
        Assert.Equal(0L, await Scalar("SELECT COUNT(*) FROM sqlite_schema WHERE name = 'Users'"));
    }

    [Theory]
    [InlineData("Title = NULL")]
    [InlineData("OwnerId = NULL")]
    [InlineData("CreatedAt = NULL")]
    [InlineData("Status = 'invalid'")]
    [InlineData("Year = 1800")]
    [InlineData("Year = 2200")]
    public async Task Schema_rejects_invalid_writes_without_changing_data(string assignment)
    {
        await Database.InitializeAsync();
        var entry = Entry(Guid.NewGuid());
        await Repository.AddAsync(entry, default);
        await Assert.ThrowsAsync<SqliteException>(() => Execute($"UPDATE WatchlistEntries SET {assignment}"));
        Assert.Equal(entry.Title, Assert.Single(await Repository.ListAsync(entry.OwnerId, default)).Title);
    }

    [Fact]
    public async Task Migrates_v1_schema_in_place_preserving_existing_rows_and_remains_repeatable()
    {
        var owner = Guid.NewGuid();
        var id = Guid.NewGuid();
        await Execute("""
            CREATE TABLE WatchlistEntries (
                Id TEXT PRIMARY KEY NOT NULL,
                OwnerId TEXT NOT NULL,
                Title TEXT NOT NULL,
                Status TEXT NOT NULL CHECK (Status IN ('planned', 'watched')),
                ImdbId TEXT,
                CreatedAt TEXT NOT NULL
            );
            CREATE INDEX IX_WatchlistEntries_Owner_Created_Id ON WatchlistEntries(OwnerId, CreatedAt, Id);
            CREATE UNIQUE INDEX UX_WatchlistEntries_Owner_Imdb ON WatchlistEntries(OwnerId, ImdbId) WHERE ImdbId IS NOT NULL;
            """);
        await Execute($"INSERT INTO WatchlistEntries (Id, OwnerId, Title, Status, ImdbId, CreatedAt) VALUES ('{id}', '{owner}', 'Legacy Movie', 'watched', 'tt0133093', '2026-11-29T12:00:00.0000000+00:00');");

        await Database.InitializeAsync();
        await Database.InitializeAsync();

        var existing = Assert.Single(await Repository.ListAsync(owner, default));
        Assert.Equal(id, existing.Id);
        Assert.Equal("Legacy Movie", existing.Title);
        Assert.Equal(WatchlistStatus.Watched, existing.Status);
        Assert.Equal("tt0133093", existing.ImdbId);
        Assert.Null(existing.Year);
        Assert.Null(existing.Director);
        Assert.Null(existing.PosterUrl);

        var updated = await Repository.UpdateAsync(owner, id, "Legacy Movie", WatchlistStatus.Watched, 1999, "Lana Wachowski", "https://example.com/legacy.jpg", default);
        Assert.NotNull(updated);
        Assert.Equal(1999, updated.Year);
        Assert.Equal("Lana Wachowski", updated.Director);
        Assert.Equal("https://example.com/legacy.jpg", updated.PosterUrl);
    }

    [Fact]
    public async Task Incompatible_schema_fails_without_data_loss()
    {
        await Execute("CREATE TABLE WatchlistEntries (Id TEXT); INSERT INTO WatchlistEntries VALUES ('keep');");
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() => Database.InitializeAsync());
        Assert.Contains("incompatible", error.Message);
        Assert.Equal("keep", await Scalar("SELECT Id FROM WatchlistEntries"));
    }

    [Fact]
    public async Task Incompatible_index_fails_without_replacing_it_or_data()
    {
        await Database.InitializeAsync();
        var entry = Entry(Guid.NewGuid());
        await Repository.AddAsync(entry, default);
        await Execute("DROP INDEX IX_WatchlistEntries_Owner_Created_Id; CREATE INDEX IX_WatchlistEntries_Owner_Created_Id ON WatchlistEntries(Title);");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Database.InitializeAsync());
        Assert.Single(await Repository.ListAsync(entry.OwnerId, default));
    }

    [Fact]
    public async Task Failed_initialization_rolls_back_new_schema_objects()
    {
        await Execute("CREATE TABLE Notes (Value TEXT); CREATE INDEX UX_WatchlistEntries_Owner_Imdb ON Notes(Value);");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Database.InitializeAsync());
        Assert.Equal(0L, await Scalar("SELECT COUNT(*) FROM sqlite_schema WHERE name IN ('WatchlistEntries', 'IX_WatchlistEntries_Owner_Created_Id')"));
        Assert.Equal(1L, await Scalar("SELECT COUNT(*) FROM sqlite_schema WHERE name = 'UX_WatchlistEntries_Owner_Imdb'"));
    }

    [Fact]
    public async Task Auth_database_is_rejected_without_creating_watchlist_table()
    {
        await Execute("CREATE TABLE Users (Id TEXT); INSERT INTO Users VALUES ('keep');");
        await Assert.ThrowsAsync<InvalidOperationException>(() => Database.InitializeAsync());
        Assert.Equal(0L, await Scalar("SELECT COUNT(*) FROM sqlite_schema WHERE name = 'WatchlistEntries'"));
        Assert.Equal("keep", await Scalar("SELECT Id FROM Users"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("InvalidKeyword=123")]
    [InlineData("Data Source=:memory:")]
    [InlineData("Data Source=temporary;Mode=Memory")]
    [InlineData("Data Source=file:shared?mode=memory&cache=shared")]
    public void Configuration_requires_a_file(string connectionString) =>
        Assert.Throws<InvalidOperationException>(() => new SqliteDatabase(connectionString));

    [Fact]
    public async Task OpenAsync_propagates_failure_and_AddInfrastructure_requires_connection_string()
    {
        var missingDirectory = Path.Combine(Path.GetTempPath(), $"missing-{Guid.NewGuid():N}", "watchlist.db");
        var unreachableDb = new SqliteDatabase($"Data Source={missingDirectory};Mode=ReadOnly");
        await Assert.ThrowsAsync<SqliteException>(() => unreachableDb.OpenAsync(default));

        var emptyConfig = new ConfigurationBuilder().Build();
        Assert.Throws<InvalidOperationException>(() => new ServiceCollection().AddInfrastructure(emptyConfig));
    }

    private async Task Execute(string sql)
    {
        await using var connection = await Database.OpenAsync(default);
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        await command.ExecuteNonQueryAsync();
    }

    private async Task<object?> Scalar(string sql)
    {
        await using var connection = await Database.OpenAsync(default);
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        return await command.ExecuteScalarAsync();
    }

    public void Dispose() { if (File.Exists(path)) File.Delete(path); }
}
