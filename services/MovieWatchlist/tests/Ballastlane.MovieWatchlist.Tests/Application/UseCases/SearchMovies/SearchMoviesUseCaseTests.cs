using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Application.UseCases.SearchMovies;
using Ballastlane.MovieWatchlist.Tests.TestSupport;

namespace Ballastlane.MovieWatchlist.Tests.Application.UseCases.SearchMovies;

public sealed class SearchMoviesUseCaseTests
{
    [Theory]
    [InlineData(MovieSearchFailure.ServiceUnavailable)]
    [InlineData(MovieSearchFailure.Timeout)]
    [InlineData(MovieSearchFailure.BadGateway)]
    public async Task Provider_failure_is_preserved_instead_of_becoming_empty_success(MovieSearchFailure failure)
    {
        var provider = new RecordingMovieSearchProvider { Response = MovieSearchResult.Failed(failure) };

        var result = await new SearchMoviesUseCase(provider).ExecuteAsync(new("Movie", "2"), default);

        Assert.Equal(failure, result.Failure);
        Assert.Null(result.Items);
        Assert.Null(result.Errors);
        Assert.Equal(2, result.Page);
        Assert.Equal(0, result.TotalResults);
    }

    [Fact]
    public async Task No_matches_is_an_empty_success()
    {
        var provider = new RecordingMovieSearchProvider { Response = MovieSearchResult.Success([], 0) };

        var result = await new SearchMoviesUseCase(provider).ExecuteAsync(new("Movie", null), default);

        Assert.Empty(result.Items!);
        Assert.Null(result.Failure);
        Assert.Null(result.Errors);
        Assert.Equal(0, result.TotalResults);
    }

    [Fact]
    public async Task Trims_title_defaults_page_to_1_and_propagates_cancellation_token()
    {
        var items = new[] { new MovieSearchItem("The Matrix", "tt0133093") };
        var provider = new RecordingMovieSearchProvider { Response = MovieSearchResult.Success(items, 5) };
        using var cts = new CancellationTokenSource();

        var result = await new SearchMoviesUseCase(provider).ExecuteAsync(new("  The  Matrix  ", null), cts.Token);

        Assert.Null(result.Errors);
        Assert.Null(result.Failure);
        Assert.Equal(("The  Matrix", 1), provider.LastCall);
        Assert.Equal(cts.Token, provider.LastToken);
        Assert.Equal(1, result.Page);
        Assert.Equal(5, result.TotalResults);
        Assert.Same(items, result.Items);
    }

    [Theory]
    [InlineData("1", 1)]
    [InlineData("100", 100)]
    public async Task Accepts_valid_page_boundaries(string rawPage, int expectedPage)
    {
        var provider = new RecordingMovieSearchProvider();

        var result = await new SearchMoviesUseCase(provider).ExecuteAsync(new("Matrix", rawPage), default);

        Assert.Null(result.Errors);
        Assert.Equal(("Matrix", expectedPage), provider.LastCall);
        Assert.Equal(expectedPage, result.Page);
    }

    [Theory]
    [InlineData(null, "1", "title")]
    [InlineData("   ", "1", "title")]
    [InlineData("Matrix", "", "page")]
    [InlineData("Matrix", "0", "page")]
    [InlineData("Matrix", "101", "page")]
    [InlineData("Matrix", "-2", "page")]
    [InlineData("Matrix", "abc", "page")]
    public async Task Invalid_input_returns_errors_without_calling_provider(string? title, string? page, string field)
    {
        var provider = new RecordingMovieSearchProvider();

        var result = await new SearchMoviesUseCase(provider).ExecuteAsync(new(title, page), default);

        Assert.Null(provider.LastCall);
        Assert.Null(result.Items);
        Assert.Null(result.Failure);
        Assert.True(result.Errors!.ContainsKey(field));
    }

    [Fact]
    public async Task Propagates_client_cancellation_from_provider()
    {
        var provider = new RecordingMovieSearchProvider();
        using var cts = new CancellationTokenSource();
        cts.Cancel();

        await Assert.ThrowsAsync<OperationCanceledException>(() =>
            new SearchMoviesUseCase(provider).ExecuteAsync(new("Matrix", "1"), cts.Token));
    }
}
