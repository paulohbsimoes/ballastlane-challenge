using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Application.UseCases.ListWatchlistEntries;

public sealed class ListWatchlistEntriesUseCase(IWatchlistRepository entries)
{
    public Task<IReadOnlyList<WatchlistEntry>> ExecuteAsync(Guid ownerId, CancellationToken cancellationToken) =>
        entries.ListAsync(ownerId, cancellationToken);
}
