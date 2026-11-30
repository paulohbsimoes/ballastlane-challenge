using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Application.Ports.Watchlist;

public interface IWatchlistRepository
{
    // False means the owner already has this IMDb ID; other failures propagate.
    Task<bool> AddAsync(WatchlistEntry entry, CancellationToken cancellationToken);
    Task<IReadOnlyList<WatchlistEntry>> ListAsync(Guid ownerId, CancellationToken cancellationToken);
    Task<WatchlistEntry?> UpdateAsync(Guid ownerId, Guid id, string title, string status, int? year, string? director, string? posterUrl, CancellationToken cancellationToken);
    Task<bool> DeleteAsync(Guid ownerId, Guid id, CancellationToken cancellationToken);
}
