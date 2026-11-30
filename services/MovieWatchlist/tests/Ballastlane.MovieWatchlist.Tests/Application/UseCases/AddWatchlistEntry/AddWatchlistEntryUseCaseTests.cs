using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry;
using Ballastlane.MovieWatchlist.Tests.TestSupport;

namespace Ballastlane.MovieWatchlist.Tests.Application.UseCases.AddWatchlistEntry;

public sealed class AddWatchlistEntryUseCaseTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("tt1234567")]
    public async Task Creates_planned_entry_for_supplied_owner(string? imdbId)
    {
        var entries = new RecordingEntries();
        var owner = Guid.NewGuid();
        var result = await new AddWatchlistEntryUseCase(entries).ExecuteAsync(owner, new("  Film  ", imdbId), default);
        Assert.Null(result.Errors);
        Assert.False(result.Duplicate);
        Assert.Same(entries.Added, result.Entry);
        Assert.Equal(owner, result.Entry!.OwnerId);
        Assert.Equal("Film", result.Entry.Title);
        Assert.Equal("planned", result.Entry.Status);
        Assert.Equal(imdbId, result.Entry.ImdbId);
    }

    [Theory]
    [InlineData(null, null, null, null, null, "title")]
    [InlineData("Movie", "invalid", null, null, null, "imdbId")]
    [InlineData("Movie", null, 1800, null, null, "year")]
    [InlineData("Movie", null, null, null, "not-a-url", "posterUrl")]
    public async Task Maps_domain_errors_before_calling_repository_or_details_provider(
        string? title,
        string? imdbId,
        int? year,
        string? director,
        string? posterUrl,
        string field)
    {
        var entries = new RecordingEntries();
        var details = new RecordingMovieDetailsProvider();
        var result = await new AddWatchlistEntryUseCase(entries, details)
            .ExecuteAsync(Guid.NewGuid(), new(title, imdbId, year, director, posterUrl), default);
        Assert.Null(entries.Added);
        Assert.Empty(details.RequestedImdbIds);
        Assert.Null(result.Entry);
        Assert.False(result.Duplicate);
        Assert.True(result.Errors!.ContainsKey(field));
    }

    [Fact]
    public async Task Enriches_missing_metadata_from_details_provider_while_preserving_caller_values()
    {
        var entries = new RecordingEntries();
        var details = new RecordingMovieDetailsProvider
        {
            Details = new MovieDetails(1998, "Lana Wachowski, Lilly Wachowski", "https://example.com/from-detail.jpg")
        };

        var result = await new AddWatchlistEntryUseCase(entries, details).ExecuteAsync(
            Guid.NewGuid(),
            new("The Matrix", "tt0133093", Year: 1999, Director: null, PosterUrl: "https://example.com/from-search.jpg"),
            default);

        Assert.Null(result.Errors);
        Assert.Equal(["tt0133093"], details.RequestedImdbIds);
        Assert.Equal(1999, result.Entry!.Year);
        Assert.Equal("Lana Wachowski, Lilly Wachowski", result.Entry.Director);
        Assert.Equal("https://example.com/from-search.jpg", result.Entry.PosterUrl);
    }

    [Fact]
    public async Task Saves_cleanly_when_details_provider_returns_null_and_skips_lookup_for_manual_entries()
    {
        var entries = new RecordingEntries();
        var details = new RecordingMovieDetailsProvider { Details = null };

        var catalogResult = await new AddWatchlistEntryUseCase(entries, details).ExecuteAsync(
            Guid.NewGuid(),
            new("The Matrix", "tt0133093", Year: 1999, PosterUrl: "https://example.com/matrix.jpg"),
            default);
        Assert.Null(catalogResult.Errors);
        Assert.Equal(1999, catalogResult.Entry!.Year);
        Assert.Null(catalogResult.Entry.Director);
        Assert.Equal(["tt0133093"], details.RequestedImdbIds);

        var manualResult = await new AddWatchlistEntryUseCase(entries, details).ExecuteAsync(
            Guid.NewGuid(),
            new("Arrival", null, Year: 2016, Director: "  Denis Villeneuve  "),
            default);
        Assert.Null(manualResult.Errors);
        Assert.Equal(2016, manualResult.Entry!.Year);
        Assert.Equal("Denis Villeneuve", manualResult.Entry.Director);
        Assert.Single(details.RequestedImdbIds);
    }

    [Fact]
    public async Task Maps_overlong_director_and_skips_details_lookup_when_metadata_is_complete()
    {
        var entries = new RecordingEntries();
        var details = new RecordingMovieDetailsProvider
        {
            Details = new MovieDetails(2000, "Other Director", "https://example.com/other.jpg")
        };

        var invalid = await new AddWatchlistEntryUseCase(entries, details)
            .ExecuteAsync(Guid.NewGuid(), new("Movie", "tt0133093", Director: new string('d', 201)), default);
        Assert.Null(entries.Added);
        Assert.Empty(details.RequestedImdbIds);
        Assert.True(invalid.Errors!.ContainsKey("director"));

        var complete = await new AddWatchlistEntryUseCase(entries, details).ExecuteAsync(
            Guid.NewGuid(),
            new("The Matrix", "tt0133093", Year: 1999, Director: "Lana Wachowski", PosterUrl: "https://example.com/matrix.jpg"),
            default);
        Assert.Null(complete.Errors);
        Assert.Empty(details.RequestedImdbIds);
        Assert.Equal(1999, complete.Entry!.Year);
        Assert.Equal("Lana Wachowski", complete.Entry.Director);
        Assert.Equal("https://example.com/matrix.jpg", complete.Entry.PosterUrl);
    }

    [Fact]
    public async Task Maps_duplicate_without_returning_an_unpersisted_entry()
    {
        var result = await new AddWatchlistEntryUseCase(new RecordingEntries { Duplicate = true })
            .ExecuteAsync(Guid.NewGuid(), new("Movie", "tt1234567"), default);
        Assert.True(result.Duplicate);
        Assert.Null(result.Entry);
        Assert.Null(result.Errors);
    }
}
