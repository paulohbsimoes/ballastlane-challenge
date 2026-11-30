using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;

namespace Ballastlane.MovieWatchlist.Application.UseCases.DeleteWatchlistEntry;

public sealed class DeleteWatchlistEntryUseCase(IWatchlistRepository entries)
{
    public Task<bool> ExecuteAsync(Guid ownerId, Guid entryId, CancellationToken cancellationToken) =>
        entries.DeleteAsync(ownerId, entryId, cancellationToken);
}
