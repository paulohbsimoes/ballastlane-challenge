using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry;

public sealed class AddWatchlistEntryUseCase(IWatchlistRepository entries, IMovieDetailsProvider? detailsProvider = null)
{
    public async Task<Result> ExecuteAsync(Guid ownerId, Request request, CancellationToken cancellationToken)
    {
        var errors = new Dictionary<string, string[]>();
        string normalizedTitle = "";
        string? validImdbId = null;
        int? validYear = null;
        string? normalizedDirector = null;
        string? validPosterUrl = null;

        try { normalizedTitle = WatchlistEntry.NormalizeTitle(request.Title); }
        catch (ArgumentException exception) { errors["title"] = [exception.Message]; }

        try { validImdbId = WatchlistEntry.ValidateImdbId(request.ImdbId); }
        catch (ArgumentException exception) { errors["imdbId"] = [exception.Message]; }

        try { validYear = WatchlistEntry.ValidateYear(request.Year); }
        catch (ArgumentException exception) { errors["year"] = [exception.Message]; }

        try { normalizedDirector = WatchlistEntry.NormalizeDirector(request.Director); }
        catch (ArgumentException exception) { errors["director"] = [exception.Message]; }

        try { validPosterUrl = WatchlistEntry.ValidatePosterUrl(request.PosterUrl); }
        catch (ArgumentException exception) { errors["posterUrl"] = [exception.Message]; }

        if (errors.Count > 0) return new(null, false, errors);

        if (validImdbId is not null && detailsProvider is not null &&
            (validYear is null || normalizedDirector is null || validPosterUrl is null))
        {
            var details = await detailsProvider.GetByImdbIdAsync(validImdbId, cancellationToken);
            if (details is not null)
            {
                validYear ??= details.Year;
                normalizedDirector ??= details.Director;
                validPosterUrl ??= details.PosterUrl;
            }
        }

        var entry = WatchlistEntry.Create(
            Guid.NewGuid(),
            ownerId,
            normalizedTitle,
            validImdbId,
            DateTimeOffset.UtcNow,
            validYear,
            normalizedDirector,
            validPosterUrl);

        return await entries.AddAsync(entry, cancellationToken)
            ? new(entry, false, null)
            : new(null, true, null);
    }
}
