using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal sealed class RecordingEntries : IWatchlistRepository
{
    public WatchlistEntry? Added { get; private set; }
    public bool Duplicate { get; init; }
    public Guid? ListedOwnerId { get; private set; }
    public IReadOnlyList<WatchlistEntry> ListedEntries { get; init; } = [];
    public (Guid OwnerId, Guid Id, string Title, string Status, int? Year, string? Director, string? PosterUrl)? Updated { get; private set; }
    public WatchlistEntry? UpdatedEntry { get; init; }
    public (Guid OwnerId, Guid Id)? Deleted { get; private set; }
    public bool DeletedResult { get; init; }

    public Task<bool> AddAsync(WatchlistEntry entry, CancellationToken cancellationToken)
    {
        Added = entry;
        return Task.FromResult(!Duplicate);
    }

    public Task<IReadOnlyList<WatchlistEntry>> ListAsync(Guid ownerId, CancellationToken cancellationToken)
    {
        ListedOwnerId = ownerId;
        return Task.FromResult(ListedEntries);
    }

    public Task<WatchlistEntry?> UpdateAsync(Guid ownerId, Guid id, string title, string status, int? year, string? director, string? posterUrl, CancellationToken cancellationToken)
    {
        Updated = (ownerId, id, title, status, year, director, posterUrl);
        return Task.FromResult(UpdatedEntry);
    }

    public Task<bool> DeleteAsync(Guid ownerId, Guid id, CancellationToken cancellationToken)
    {
        Deleted = (ownerId, id);
        return Task.FromResult(DeletedResult);
    }
}
