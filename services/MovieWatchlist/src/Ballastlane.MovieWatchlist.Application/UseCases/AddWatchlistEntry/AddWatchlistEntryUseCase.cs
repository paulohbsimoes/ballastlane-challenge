using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry;

public sealed class AddWatchlistEntryUseCase(IWatchlistRepository entries)
{
    public async Task<Result> ExecuteAsync(Guid ownerId, Request request, CancellationToken cancellationToken)
    {
        WatchlistEntry entry;
        try
        {
            entry = WatchlistEntry.Create(Guid.NewGuid(), ownerId, request.Title, request.ImdbId, DateTimeOffset.UtcNow);
        }
        catch (ArgumentException exception) when (exception.ParamName is "title" or "imdbId")
        {
            return new(null, false, new() { [exception.ParamName] = [exception.Message] });
        }
        return await entries.AddAsync(entry, cancellationToken)
            ? new(entry, false, null)
            : new(null, true, null);
    }
}
