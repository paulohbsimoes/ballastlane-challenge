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
    public async Task Enriches_search_results_with_director_and_handles_missing_details_gracefully()
    {
        var items = new[]
        {
            new MovieSearchItem("Alice in Wonderland", "tt1014759", 2010, "https://example.com/2010.jpg"),
            new MovieSearchItem("Alice in Wonderland", "tt0043274", 1951, null)
        };
        var provider = new RecordingMovieSearchProvider { Response = MovieSearchResult.Success(items, 2) };
        var details = new RecordingMovieDetailsProvider
        {
            Details = new MovieDetails(2010, "Tim Burton", "https://example.com/detail.jpg")
        };

        var result = await new SearchMoviesUseCase(provider, details).ExecuteAsync(new("Alice", "1"), default);

        Assert.Null(result.Failure);
        Assert.Equal(2, result.Items!.Count);
        Assert.Equal("Tim Burton", result.Items[0].Director);
        Assert.Equal("https://example.com/2010.jpg", result.Items[0].PosterUrl);
        Assert.Equal("https://example.com/detail.jpg", result.Items[1].PosterUrl);
        Assert.Equal(2, details.RequestedImdbIds.Count);

        var unavailableDetails = new RecordingMovieDetailsProvider { Details = null };
        var fallback = await new SearchMoviesUseCase(provider, unavailableDetails).ExecuteAsync(new("Alice", "1"), default);
        Assert.Null(fallback.Failure);
        Assert.All(fallback.Items!, item => Assert.Null(item.Director));

        var alreadyEnriched = new[]
        {
            new MovieSearchItem("Arrival", "tt2543164", 2016, "https://example.com/arrival.jpg", "Denis Villeneuve")
        };
        var enrichedProvider = new RecordingMovieSearchProvider { Response = MovieSearchResult.Success(alreadyEnriched, 1) };
        var skippedDetails = new RecordingMovieDetailsProvider { Details = new MovieDetails(2000, "Other", null) };
        var preserved = await new SearchMoviesUseCase(enrichedProvider, skippedDetails).ExecuteAsync(new("Arrival", "1"), default);
        Assert.Empty(skippedDetails.RequestedImdbIds);
        Assert.Equal("Denis Villeneuve", Assert.Single(preserved.Items!).Director);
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
