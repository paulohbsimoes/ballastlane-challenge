using System.Globalization;
using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Application.UseCases.LookupMovieCover;

public sealed class LookupMovieCoverUseCase(IMovieDetailsProvider detailsProvider)
{
    public async Task<Result> ExecuteAsync(Request request, CancellationToken cancellationToken)
    {
        var errors = new Dictionary<string, string[]>();
        var normalizedTitle = "";

        try { normalizedTitle = WatchlistEntry.NormalizeTitle(request.Title); }
        catch (ArgumentException exception) { errors["title"] = [exception.Message]; }

        int? parsedYear = null;
        if (!string.IsNullOrWhiteSpace(request.Year))
        {
            var trimmedYear = request.Year.Trim();
            if (!int.TryParse(trimmedYear, NumberStyles.None, CultureInfo.InvariantCulture, out var yearValue) ||
                yearValue is < WatchlistEntry.MinYear or > WatchlistEntry.MaxYear)
            {
                errors["year"] = [$"Year must be a whole number between {WatchlistEntry.MinYear} and {WatchlistEntry.MaxYear}."];
            }
            else
            {
                parsedYear = yearValue;
            }
        }

        if (errors.Count > 0) return new(null, null, errors);

        var response = await detailsProvider.LookupByTitleAsync(normalizedTitle, parsedYear, cancellationToken);
        return response.Failure is not null
            ? new(null, response.Failure, null)
            : new(response.Details, null, null);
    }
}
