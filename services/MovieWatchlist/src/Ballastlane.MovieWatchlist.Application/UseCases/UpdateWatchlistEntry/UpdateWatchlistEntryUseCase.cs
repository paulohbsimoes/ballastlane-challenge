using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Application.UseCases.UpdateWatchlistEntry;

public sealed class UpdateWatchlistEntryUseCase(IWatchlistRepository entries)
{
    public async Task<Result> ExecuteAsync(Guid ownerId, Guid entryId, Request request, CancellationToken cancellationToken)
    {
        var errors = new Dictionary<string, string[]>();
        string normalizedTitle = "";
        string validStatus = "";

        try { normalizedTitle = WatchlistEntry.NormalizeTitle(request.Title); }
        catch (ArgumentException exception) { errors["title"] = [exception.Message]; }

        try { validStatus = WatchlistStatus.Validate(request.Status); }
        catch (ArgumentException exception) { errors["status"] = [exception.Message]; }

        if (errors.Count > 0) return new(null, false, errors);

        var updated = await entries.UpdateAsync(ownerId, entryId, normalizedTitle, validStatus, cancellationToken);
        return updated is not null ? new(updated, false, null) : new(null, true, null);
    }
}
