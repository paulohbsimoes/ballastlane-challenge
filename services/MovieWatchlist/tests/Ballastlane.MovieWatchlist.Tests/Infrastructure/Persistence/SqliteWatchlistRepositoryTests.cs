using Ballastlane.MovieWatchlist.Domain;
using Ballastlane.MovieWatchlist.Infrastructure.Persistence;
using Microsoft.Data.Sqlite;

namespace Ballastlane.MovieWatchlist.Tests.Infrastructure.Persistence;

public sealed class SqliteWatchlistRepositoryTests : IDisposable
{
    private readonly string path = Path.Combine(Path.GetTempPath(), $"watchlist-repo-{Guid.NewGuid():N}.db");
    private SqliteDatabase Database => new($"Data Source={path};Pooling=False");
    private SqliteWatchlistRepository Repository => new(Database);

    private static WatchlistEntry Entry(Guid owner, string? imdb = null, Guid? id = null, DateTimeOffset? time = null) =>
        WatchlistEntry.Create(id ?? Guid.NewGuid(), owner, "Film'; DROP TABLE WatchlistEntries;--", imdb, time ?? DateTimeOffset.UtcNow);

    [Fact]
    public async Task Lists_are_owner_scoped_and_ordered_by_time_then_id()
    {
        await Database.InitializeAsync();
        var owner = Guid.NewGuid();
        var time = DateTimeOffset.UtcNow;
        var first = Entry(owner, id: Guid.Parse("00000000-0000-0000-0000-000000000001"), time: time);
        var second = Entry(owner, id: Guid.Parse("00000000-0000-0000-0000-000000000002"), time: time);
        var third = Entry(owner, time: time.AddSeconds(1));
        foreach (var entry in new[] { third, second, Entry(Guid.NewGuid()), first })
            await Repository.AddAsync(entry, default);
        Assert.Equal(new[] { first.Id, second.Id, third.Id }, (await Repository.ListAsync(owner, default)).Select(e => e.Id));
        Assert.Empty(await Repository.ListAsync(Guid.NewGuid(), default));
    }

    [Fact]
    public async Task Duplicate_imdb_is_per_owner_manual_duplicates_are_allowed_and_other_failures_propagate()
    {
        await Database.InitializeAsync();
        var entry = Entry(Guid.NewGuid(), "tt1234567");
        Assert.True(await Repository.AddAsync(entry, default));
        Assert.False(await Repository.AddAsync(Entry(entry.OwnerId, entry.ImdbId), default));
        Assert.True(await Repository.AddAsync(Entry(Guid.NewGuid(), entry.ImdbId), default));
        Assert.True(await Repository.AddAsync(Entry(entry.OwnerId), default));
        Assert.True(await Repository.AddAsync(Entry(entry.OwnerId), default));
        await Assert.ThrowsAsync<SqliteException>(() => Repository.AddAsync(Entry(entry.OwnerId, id: entry.Id), default));
        await Execute("CREATE UNIQUE INDEX UniqueOwnerTitle ON WatchlistEntries(OwnerId, Title) WHERE ImdbId IS NOT NULL;");
        await Assert.ThrowsAsync<SqliteException>(() => Repository.AddAsync(Entry(entry.OwnerId, "tt7654321"), default));
        await Execute("DROP TABLE WatchlistEntries;");
        await Assert.ThrowsAsync<SqliteException>(() => Repository.AddAsync(Entry(entry.OwnerId), default));
    }

    [Fact]
    public async Task Concurrent_duplicate_inserts_leave_one_row()
    {
        await Database.InitializeAsync();
        var owner = Guid.NewGuid();
        var results = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => Task.Run(() => Repository.AddAsync(Entry(owner, "tt1234567"), default))));
        Assert.Single(results, value => value);
        Assert.Single(await Repository.ListAsync(owner, default));
    }

    [Fact]
    public async Task Mutations_are_owner_scoped_atomic_and_preserve_immutable_values()
    {
        await Database.InitializeAsync();
        var entry = WatchlistEntry.Create(
            Guid.NewGuid(), Guid.NewGuid(), "Film'; DROP TABLE WatchlistEntries;--", "tt1234567", DateTimeOffset.UtcNow,
            year: 1999, director: "Original Director", posterUrl: "https://example.com/poster.jpg");
        await Repository.AddAsync(entry, default);
        Assert.Null(await Repository.UpdateAsync(Guid.NewGuid(), entry.Id, "changed", "watched", 2001, "Other", null, default));
        Assert.Null(await Repository.UpdateAsync(entry.OwnerId, Guid.NewGuid(), "changed", "watched", 2001, "Other", null, default));
        Assert.False(await Repository.DeleteAsync(Guid.NewGuid(), entry.Id, default));
        Assert.False(await Repository.DeleteAsync(entry.OwnerId, Guid.NewGuid(), default));
        await Assert.ThrowsAsync<ArgumentException>(() => Repository.UpdateAsync(entry.OwnerId, entry.Id, "changed", "invalid", 2001, "Other", null, default));
        var unchanged = Assert.Single(await Repository.ListAsync(entry.OwnerId, default));
        Assert.Equal(entry.Title, unchanged.Title);
        Assert.Equal(1999, unchanged.Year);
        Assert.Equal("Original Director", unchanged.Director);
        Assert.Equal("https://example.com/poster.jpg", unchanged.PosterUrl);
        var updated = await Repository.UpdateAsync(entry.OwnerId, entry.Id, " updated ", "watched", 2003, "  New Director  ", "  https://example.com/new.jpg  ", default);
        Assert.NotNull(updated);
        Assert.Equal("updated", updated.Title);
        Assert.Equal("watched", updated.Status);
        Assert.Equal(2003, updated.Year);
        Assert.Equal("New Director", updated.Director);
        Assert.Equal("https://example.com/new.jpg", updated.PosterUrl);
        Assert.Equal(entry.Id, updated.Id);
        Assert.Equal(entry.OwnerId, updated.OwnerId);
        Assert.Equal(entry.ImdbId, updated.ImdbId);
        Assert.Equal(entry.CreatedAt, updated.CreatedAt);
        var cleared = await Repository.UpdateAsync(entry.OwnerId, entry.Id, "updated", "planned", null, "   ", "   ", default);
        Assert.NotNull(cleared);
        Assert.Null(cleared.Year);
        Assert.Null(cleared.Director);
        Assert.Null(cleared.PosterUrl);
        Assert.True(await Repository.DeleteAsync(entry.OwnerId, entry.Id, default));
        Assert.False(await Repository.DeleteAsync(entry.OwnerId, entry.Id, default));
        Assert.Empty(await Repository.ListAsync(entry.OwnerId, default));
    }

    private async Task Execute(string sql)
    {
        await using var connection = await Database.OpenAsync(default);
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        await command.ExecuteNonQueryAsync();
    }

    public void Dispose() { if (File.Exists(path)) File.Delete(path); }
}
