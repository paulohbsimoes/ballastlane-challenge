using Ballastlane.MovieWatchlist.Application.Ports.Movies;

namespace Ballastlane.MovieWatchlist.Application.UseCases.LookupMovieCover;

public sealed record Result(
    MovieDetails? Details,
    MovieSearchFailure? Failure,
    Dictionary<string, string[]>? Errors);
