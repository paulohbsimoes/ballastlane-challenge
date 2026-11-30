using Ballastlane.MovieWatchlist.Application.Ports.Movies;

namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal sealed class RecordingMovieDetailsProvider : IMovieDetailsProvider
{
    public List<string> RequestedImdbIds { get; } = [];
    public (string Title, int? Year)? LastTitleLookup { get; private set; }
    public CancellationToken LastToken { get; private set; }
    public MovieDetails? Details { get; init; }
    public MovieCoverLookupResult LookupResult { get; init; } = MovieCoverLookupResult.Success(null);

    public Task<MovieDetails?> GetByImdbIdAsync(string imdbId, CancellationToken cancellationToken)
    {
        RequestedImdbIds.Add(imdbId);
        return Task.FromResult(Details);
    }

    public Task<MovieCoverLookupResult> LookupByTitleAsync(string title, int? year, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        LastTitleLookup = (title, year);
        LastToken = cancellationToken;
        return Task.FromResult(LookupResult);
    }
}
