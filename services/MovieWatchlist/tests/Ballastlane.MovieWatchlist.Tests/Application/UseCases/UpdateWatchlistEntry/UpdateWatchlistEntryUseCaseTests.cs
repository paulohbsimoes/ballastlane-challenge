using Ballastlane.MovieWatchlist.Application.UseCases.UpdateWatchlistEntry;
using Ballastlane.MovieWatchlist.Domain;
using Ballastlane.MovieWatchlist.Tests.TestSupport;

namespace Ballastlane.MovieWatchlist.Tests.Application.UseCases.UpdateWatchlistEntry;

public sealed class UpdateWatchlistEntryUseCaseTests
{
    [Fact]
    public async Task Validates_and_normalizes_before_updating_repository()
    {
        var owner = Guid.NewGuid();
        var id = Guid.NewGuid();
        var returned = WatchlistEntry.Rehydrate(id, owner, "Updated  Title", WatchlistStatus.Watched, "tt1234567", DateTimeOffset.UtcNow, 1999, "Lana Wachowski", "https://example.com/poster.jpg");
        var entries = new RecordingEntries { UpdatedEntry = returned };

        var result = await new UpdateWatchlistEntryUseCase(entries).ExecuteAsync(
            owner, id, new("  Updated  Title  ", "watched", 1999, "  Lana Wachowski  ", "  https://example.com/poster.jpg  "), default);

        Assert.Null(result.Errors);
        Assert.False(result.NotFound);
        Assert.Same(returned, result.Entry);
        Assert.Equal((owner, id, "Updated  Title", "watched", 1999, "Lana Wachowski", "https://example.com/poster.jpg"), entries.Updated);
    }

    [Theory]
    [InlineData(null, "watched", null, null, null, "title")]
    [InlineData("Movie", "invalid", null, null, null, "status")]
    [InlineData("Movie", "watched", 1800, null, null, "year")]
    [InlineData("Movie", "watched", null, null, "not-a-url", "posterUrl")]
    public async Task Maps_domain_errors_without_calling_repository(string? title, string? status, int? year, string? director, string? posterUrl, string field)
    {
        var entries = new RecordingEntries();

        var result = await new UpdateWatchlistEntryUseCase(entries).ExecuteAsync(
            Guid.NewGuid(), Guid.NewGuid(), new(title, status, year, director, posterUrl), default);

        Assert.Null(entries.Updated);
        Assert.Null(result.Entry);
        Assert.False(result.NotFound);
        Assert.True(result.Errors!.ContainsKey(field));
    }

    [Fact]
    public async Task Maps_overlong_director_without_calling_repository()
    {
        var entries = new RecordingEntries();

        var result = await new UpdateWatchlistEntryUseCase(entries).ExecuteAsync(
            Guid.NewGuid(), Guid.NewGuid(), new("Movie", "watched", Director: new string('d', 201)), default);

        Assert.Null(entries.Updated);
        Assert.Null(result.Entry);
        Assert.False(result.NotFound);
        Assert.True(result.Errors!.ContainsKey("director"));
    }

    [Fact]
    public async Task Reports_both_title_and_status_errors_together()
    {
        var entries = new RecordingEntries();

        var result = await new UpdateWatchlistEntryUseCase(entries).ExecuteAsync(Guid.NewGuid(), Guid.NewGuid(), new(" ", "bad"), default);

        Assert.Null(entries.Updated);
        Assert.Equal(new[] { "status", "title" }, result.Errors!.Keys.Order());
    }

    [Fact]
    public async Task Maps_missing_or_unowned_entry_to_not_found()
    {
        var result = await new UpdateWatchlistEntryUseCase(new RecordingEntries { UpdatedEntry = null })
            .ExecuteAsync(Guid.NewGuid(), Guid.NewGuid(), new("Movie", "planned"), default);

        Assert.True(result.NotFound);
        Assert.Null(result.Entry);
        Assert.Null(result.Errors);
    }
}
