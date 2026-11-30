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
    [InlineData(null, null, "title")]
    [InlineData("Movie", "invalid", "imdbId")]
    public async Task Maps_domain_errors_before_calling_repository(string? title, string? imdbId, string field)
    {
        var entries = new RecordingEntries();
        var result = await new AddWatchlistEntryUseCase(entries).ExecuteAsync(Guid.NewGuid(), new(title, imdbId), default);
        Assert.Null(entries.Added);
        Assert.Null(result.Entry);
        Assert.False(result.Duplicate);
        Assert.True(result.Errors!.ContainsKey(field));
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
