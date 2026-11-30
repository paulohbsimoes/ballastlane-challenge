using Ballastlane.MovieWatchlist.Application.Ports.Movies;

namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal sealed class RecordingMovieDetailsProvider : IMovieDetailsProvider
{
    public List<string> RequestedImdbIds { get; } = [];
    public MovieDetails? Details { get; init; }

    public Task<MovieDetails?> GetByImdbIdAsync(string imdbId, CancellationToken cancellationToken)
    {
        RequestedImdbIds.Add(imdbId);
        return Task.FromResult(Details);
    }
}
