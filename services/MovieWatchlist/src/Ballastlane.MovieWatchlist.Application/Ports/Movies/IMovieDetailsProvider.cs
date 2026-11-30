namespace Ballastlane.MovieWatchlist.Application.Ports.Movies;

public sealed record MovieDetails(int? Year, string? Director, string? PosterUrl);

public interface IMovieDetailsProvider
{
    Task<MovieDetails?> GetByImdbIdAsync(string imdbId, CancellationToken cancellationToken);
}
