namespace Ballastlane.MovieWatchlist.Application.Ports.Movies;

public sealed record MovieDetails(int? Year, string? Director, string? PosterUrl);

public sealed record MovieCoverLookupResult(MovieDetails? Details, MovieSearchFailure? Failure)
{
    public static MovieCoverLookupResult Success(MovieDetails? details) => new(details, null);
    public static MovieCoverLookupResult Failed(MovieSearchFailure failure) => new(null, failure);
}

public interface IMovieDetailsProvider
{
    Task<MovieDetails?> GetByImdbIdAsync(string imdbId, CancellationToken cancellationToken);
    Task<MovieCoverLookupResult> LookupByTitleAsync(string title, int? year, CancellationToken cancellationToken);
}
