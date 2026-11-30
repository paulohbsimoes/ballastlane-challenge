using System.Globalization;
using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Domain;
using Microsoft.Data.Sqlite;

namespace Ballastlane.MovieWatchlist.Infrastructure.Persistence;

public sealed class SqliteWatchlistRepository(SqliteDatabase database) : IWatchlistRepository
{
    public async Task<bool> AddAsync(WatchlistEntry entry, CancellationToken cancellationToken)
    {
        await using var connection = await database.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO WatchlistEntries (Id, OwnerId, Title, Status, ImdbId, CreatedAt)
            VALUES ($id, $owner, $title, $status, $imdb, $created)
            ON CONFLICT (OwnerId, ImdbId) WHERE ImdbId IS NOT NULL DO NOTHING
            """;
        command.Parameters.AddWithValue("$id", entry.Id.ToString());
        command.Parameters.AddWithValue("$owner", entry.OwnerId.ToString());
        command.Parameters.AddWithValue("$title", entry.Title);
        command.Parameters.AddWithValue("$status", entry.Status);
        command.Parameters.AddWithValue("$imdb", (object?)entry.ImdbId ?? DBNull.Value);
        command.Parameters.AddWithValue("$created", entry.CreatedAt.ToString("O", CultureInfo.InvariantCulture));
        return await command.ExecuteNonQueryAsync(cancellationToken) == 1;
    }

    public async Task<IReadOnlyList<WatchlistEntry>> ListAsync(Guid ownerId, CancellationToken cancellationToken)
    {
        await using var connection = await database.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT Id, OwnerId, Title, Status, ImdbId, CreatedAt FROM WatchlistEntries WHERE OwnerId = $owner ORDER BY CreatedAt, Id";
        command.Parameters.AddWithValue("$owner", ownerId.ToString());
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var entries = new List<WatchlistEntry>();
        while (await reader.ReadAsync(cancellationToken)) entries.Add(Read(reader));
        return entries;
    }

    public async Task<WatchlistEntry?> UpdateAsync(Guid ownerId, Guid id, string title, string status, CancellationToken cancellationToken)
    {
        var normalizedTitle = WatchlistEntry.NormalizeTitle(title);
        var validStatus = WatchlistStatus.Validate(status);
        await using var connection = await database.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandText = """
            UPDATE WatchlistEntries SET Title = $title, Status = $status WHERE OwnerId = $owner AND Id = $id
            RETURNING Id, OwnerId, Title, Status, ImdbId, CreatedAt
            """;
        command.Parameters.AddWithValue("$owner", ownerId.ToString());
        command.Parameters.AddWithValue("$id", id.ToString());
        command.Parameters.AddWithValue("$title", normalizedTitle);
        command.Parameters.AddWithValue("$status", validStatus);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken) ? Read(reader) : null;
    }

    public async Task<bool> DeleteAsync(Guid ownerId, Guid id, CancellationToken cancellationToken)
    {
        await using var connection = await database.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandText = "DELETE FROM WatchlistEntries WHERE OwnerId = $owner AND Id = $id";
        command.Parameters.AddWithValue("$owner", ownerId.ToString());
        command.Parameters.AddWithValue("$id", id.ToString());
        return await command.ExecuteNonQueryAsync(cancellationToken) == 1;
    }

    private static WatchlistEntry Read(SqliteDataReader reader) => WatchlistEntry.Rehydrate(
        Guid.Parse(reader.GetString(0)), Guid.Parse(reader.GetString(1)), reader.GetString(2), reader.GetString(3),
        reader.IsDBNull(4) ? null : reader.GetString(4), DateTimeOffset.Parse(reader.GetString(5), CultureInfo.InvariantCulture));
}
