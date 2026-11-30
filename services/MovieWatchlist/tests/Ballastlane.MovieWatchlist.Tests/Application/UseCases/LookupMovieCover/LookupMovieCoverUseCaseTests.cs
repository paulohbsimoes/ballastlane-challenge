using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Application.UseCases.LookupMovieCover;
using Ballastlane.MovieWatchlist.Tests.TestSupport;

namespace Ballastlane.MovieWatchlist.Tests.Application.UseCases.LookupMovieCover;

public sealed class LookupMovieCoverUseCaseTests
{
    [Fact]
    public async Task Trims_title_parses_optional_year_and_returns_details()
    {
        var expected = new MovieDetails(2016, "Denis Villeneuve", "https://example.com/arrival.jpg");
        var provider = new RecordingMovieDetailsProvider { LookupResult = MovieCoverLookupResult.Success(expected) };

        var result = await new LookupMovieCoverUseCase(provider).ExecuteAsync(new("  Arrival  ", " 2016 "), default);

        Assert.Null(result.Errors);
        Assert.Null(result.Failure);
        Assert.Equal(expected, result.Details);
        Assert.Equal(("Arrival", 2016), provider.LastTitleLookup);
    }

    [Theory]
    [InlineData(null, null, "title")]
    [InlineData("   ", "2016", "title")]
    [InlineData("Arrival", "1800", "year")]
    [InlineData("Arrival", "abc", "year")]
    public async Task Invalid_inputs_return_validation_errors_without_calling_provider(string? title, string? year, string field)
    {
        var provider = new RecordingMovieDetailsProvider();

        var result = await new LookupMovieCoverUseCase(provider).ExecuteAsync(new(title, year), default);

        Assert.Null(provider.LastTitleLookup);
        Assert.Null(result.Details);
        Assert.True(result.Errors!.ContainsKey(field));
    }

    [Fact]
    public async Task Preserves_provider_failure()
    {
        var provider = new RecordingMovieDetailsProvider { LookupResult = MovieCoverLookupResult.Failed(MovieSearchFailure.ServiceUnavailable) };

        var result = await new LookupMovieCoverUseCase(provider).ExecuteAsync(new("Arrival", null), default);

        Assert.Equal(MovieSearchFailure.ServiceUnavailable, result.Failure);
        Assert.Null(result.Details);
    }
}
