using System.Globalization;
using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Application.UseCases.SearchMovies;

public sealed class SearchMoviesUseCase(IMovieSearchProvider provider, IMovieDetailsProvider? detailsProvider = null)
{
    public async Task<Result> ExecuteAsync(Request request, CancellationToken cancellationToken)
    {
        var errors = new Dictionary<string, string[]>();
        var normalizedTitle = "";

        try { normalizedTitle = WatchlistEntry.NormalizeTitle(request.Title); }
        catch (ArgumentException exception) { errors["title"] = [exception.Message]; }

        var page = 1;
        if (request.Page is not null &&
            (!int.TryParse(request.Page, NumberStyles.None, CultureInfo.InvariantCulture, out page) || page is < 1 or > 100))
            errors["page"] = ["Page must be an integer between 1 and 100."];

        if (errors.Count > 0) return new(null, 0, 0, null, errors);

        var response = await provider.SearchAsync(normalizedTitle, page, cancellationToken);
        if (response.Failure is not null)
            return new(null, page, 0, response.Failure, null);

        if (response.Items is { Count: > 0 } && detailsProvider is not null)
        {
            var enriched = await Task.WhenAll(response.Items.Select(async item =>
            {
                if (item.Director is not null) return item;
                var details = await detailsProvider.GetByImdbIdAsync(item.ImdbId, cancellationToken);
                return details is null
                    ? item
                    : item with
                    {
                        Year = item.Year ?? details.Year,
                        PosterUrl = item.PosterUrl ?? details.PosterUrl,
                        Director = details.Director
                    };
            }));
            return new(enriched, page, response.TotalResults, null, null);
        }

        return new(response.Items, page, response.TotalResults, null, null);
    }
}
