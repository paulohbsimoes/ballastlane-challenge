using Ballastlane.MovieWatchlist.Application.Ports.Movies;

namespace Ballastlane.MovieWatchlist.Application.UseCases.SearchMovies;

public sealed record Result(
    IReadOnlyList<MovieSearchItem>? Items,
    int Page,
    int TotalResults,
    MovieSearchFailure? Failure,
    Dictionary<string, string[]>? Errors);
