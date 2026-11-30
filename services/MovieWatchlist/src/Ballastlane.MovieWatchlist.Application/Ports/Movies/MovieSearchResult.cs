namespace Ballastlane.MovieWatchlist.Application.Ports.Movies;

public sealed record MovieSearchResult(
    IReadOnlyList<MovieSearchItem>? Items,
    int TotalResults,
    MovieSearchFailure? Failure)
{
    public static MovieSearchResult Success(IReadOnlyList<MovieSearchItem> items, int totalResults) =>
        new(items, totalResults, null);

    public static MovieSearchResult Failed(MovieSearchFailure failure) =>
        new(null, 0, failure);
}
