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
        int? validYear = null;
        string? normalizedDirector = null;
        string? validPosterUrl = null;

        try { normalizedTitle = WatchlistEntry.NormalizeTitle(request.Title); }
        catch (ArgumentException exception) { errors["title"] = [exception.Message]; }

        try { validStatus = WatchlistStatus.Validate(request.Status); }
        catch (ArgumentException exception) { errors["status"] = [exception.Message]; }

        try { validYear = WatchlistEntry.ValidateYear(request.Year); }
        catch (ArgumentException exception) { errors["year"] = [exception.Message]; }

        try { normalizedDirector = WatchlistEntry.NormalizeDirector(request.Director); }
        catch (ArgumentException exception) { errors["director"] = [exception.Message]; }

        try { validPosterUrl = WatchlistEntry.ValidatePosterUrl(request.PosterUrl); }
        catch (ArgumentException exception) { errors["posterUrl"] = [exception.Message]; }

        if (errors.Count > 0) return new(null, false, errors);

        var updated = await entries.UpdateAsync(ownerId, entryId, normalizedTitle, validStatus, validYear, normalizedDirector, validPosterUrl, cancellationToken);
        return updated is not null ? new(updated, false, null) : new(null, true, null);
    }
}
