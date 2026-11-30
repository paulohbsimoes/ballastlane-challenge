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
            INSERT INTO WatchlistEntries (Id, OwnerId, Title, Status, ImdbId, CreatedAt, Year, Director, PosterUrl)
            VALUES ($id, $owner, $title, $status, $imdb, $created, $year, $director, $posterUrl)
            ON CONFLICT (OwnerId, ImdbId) WHERE ImdbId IS NOT NULL DO NOTHING
            """;
        command.Parameters.AddWithValue("$id", entry.Id.ToString());
        command.Parameters.AddWithValue("$owner", entry.OwnerId.ToString());
        command.Parameters.AddWithValue("$title", entry.Title);
        command.Parameters.AddWithValue("$status", entry.Status);
        command.Parameters.AddWithValue("$imdb", (object?)entry.ImdbId ?? DBNull.Value);
        command.Parameters.AddWithValue("$created", entry.CreatedAt.ToString("O", CultureInfo.InvariantCulture));
        command.Parameters.AddWithValue("$year", (object?)entry.Year ?? DBNull.Value);
        command.Parameters.AddWithValue("$director", (object?)entry.Director ?? DBNull.Value);
        command.Parameters.AddWithValue("$posterUrl", (object?)entry.PosterUrl ?? DBNull.Value);
        return await command.ExecuteNonQueryAsync(cancellationToken) == 1;
    }

    public async Task<IReadOnlyList<WatchlistEntry>> ListAsync(Guid ownerId, CancellationToken cancellationToken)
    {
        await using var connection = await database.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT Id, OwnerId, Title, Status, ImdbId, CreatedAt, Year, Director, PosterUrl FROM WatchlistEntries WHERE OwnerId = $owner ORDER BY CreatedAt, Id";
        command.Parameters.AddWithValue("$owner", ownerId.ToString());
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var entries = new List<WatchlistEntry>();
        while (await reader.ReadAsync(cancellationToken)) entries.Add(Read(reader));
        return entries;
    }

    public async Task<WatchlistEntry?> UpdateAsync(
        Guid ownerId,
        Guid id,
        string title,
        string status,
        int? year,
        string? director,
        string? posterUrl,
        CancellationToken cancellationToken)
    {
        var normalizedTitle = WatchlistEntry.NormalizeTitle(title);
        var validStatus = WatchlistStatus.Validate(status);
        var validYear = WatchlistEntry.ValidateYear(year);
        var normalizedDirector = WatchlistEntry.NormalizeDirector(director);
        var validPosterUrl = WatchlistEntry.ValidatePosterUrl(posterUrl);
        await using var connection = await database.OpenAsync(cancellationToken);
        using var command = connection.CreateCommand();
        command.CommandText = """
            UPDATE WatchlistEntries SET Title = $title, Status = $status, Year = $year, Director = $director, PosterUrl = $posterUrl WHERE OwnerId = $owner AND Id = $id
            RETURNING Id, OwnerId, Title, Status, ImdbId, CreatedAt, Year, Director, PosterUrl
            """;
        command.Parameters.AddWithValue("$owner", ownerId.ToString());
        command.Parameters.AddWithValue("$id", id.ToString());
        command.Parameters.AddWithValue("$title", normalizedTitle);
        command.Parameters.AddWithValue("$status", validStatus);
        command.Parameters.AddWithValue("$year", (object?)validYear ?? DBNull.Value);
        command.Parameters.AddWithValue("$director", (object?)normalizedDirector ?? DBNull.Value);
        command.Parameters.AddWithValue("$posterUrl", (object?)validPosterUrl ?? DBNull.Value);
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
        Guid.Parse(reader.GetString(0)),
        Guid.Parse(reader.GetString(1)),
        reader.GetString(2),
        reader.GetString(3),
        reader.IsDBNull(4) ? null : reader.GetString(4),
        DateTimeOffset.Parse(reader.GetString(5), CultureInfo.InvariantCulture),
        reader.IsDBNull(6) ? null : reader.GetInt32(6),
        reader.IsDBNull(7) ? null : reader.GetString(7),
        reader.IsDBNull(8) ? null : reader.GetString(8));
}
