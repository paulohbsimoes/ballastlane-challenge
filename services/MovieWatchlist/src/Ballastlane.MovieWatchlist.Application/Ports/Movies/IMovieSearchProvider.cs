namespace Ballastlane.MovieWatchlist.Application.Ports.Movies;

public interface IMovieSearchProvider
{
    Task<MovieSearchResult> SearchAsync(string title, int page, CancellationToken cancellationToken);
}
