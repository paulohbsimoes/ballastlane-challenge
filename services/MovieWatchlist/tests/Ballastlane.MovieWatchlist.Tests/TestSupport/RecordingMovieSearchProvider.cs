using Ballastlane.MovieWatchlist.Application.Ports.Movies;

namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal sealed class RecordingMovieSearchProvider : IMovieSearchProvider
{
    public (string Title, int Page)? LastCall { get; private set; }
    public CancellationToken LastToken { get; private set; }
    public MovieSearchResult Response { get; init; } = MovieSearchResult.Success([], 0);

    public Task<MovieSearchResult> SearchAsync(string title, int page, CancellationToken cancellationToken)
    {
        LastCall = (title, page);
        LastToken = cancellationToken;
        cancellationToken.ThrowIfCancellationRequested();
        return Task.FromResult(Response);
    }
}
