using Ballastlane.MovieWatchlist.Domain;
using Ballastlane.MovieWatchlist.Infrastructure.Persistence;
using Microsoft.Data.Sqlite;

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
    public async Task Schema_rejects_invalid_writes_without_changing_data(string assignment)
    {
        await Database.InitializeAsync();
        var entry = Entry(Guid.NewGuid());
        await Repository.AddAsync(entry, default);
        await Assert.ThrowsAsync<SqliteException>(() => Execute($"UPDATE WatchlistEntries SET {assignment}"));
        Assert.Equal(entry.Title, Assert.Single(await Repository.ListAsync(entry.OwnerId, default)).Title);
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
    [InlineData("Data Source=:memory:")]
    [InlineData("Data Source=temporary;Mode=Memory")]
    [InlineData("Data Source=file:shared?mode=memory&cache=shared")]
    public void Configuration_requires_a_file(string connectionString) =>
        Assert.Throws<InvalidOperationException>(() => new SqliteDatabase(connectionString));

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
