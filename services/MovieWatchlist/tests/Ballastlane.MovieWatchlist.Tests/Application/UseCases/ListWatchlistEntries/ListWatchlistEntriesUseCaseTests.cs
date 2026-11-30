using Ballastlane.MovieWatchlist.Application.UseCases.ListWatchlistEntries;
using Ballastlane.MovieWatchlist.Domain;
using Ballastlane.MovieWatchlist.Tests.TestSupport;

namespace Ballastlane.MovieWatchlist.Tests.Application.UseCases.ListWatchlistEntries;

public sealed class ListWatchlistEntriesUseCaseTests
{
    [Fact]
    public async Task Lists_entries_for_authenticated_owner()
    {
        var owner = Guid.NewGuid();
        var expected = new[]
        {
            WatchlistEntry.Create(Guid.NewGuid(), owner, "First", null, DateTimeOffset.UtcNow),
            WatchlistEntry.Create(Guid.NewGuid(), owner, "Second", "tt1234567", DateTimeOffset.UtcNow)
        };
        var entries = new RecordingEntries { ListedEntries = expected };

        var actual = await new ListWatchlistEntriesUseCase(entries).ExecuteAsync(owner, default);

        Assert.Equal(owner, entries.ListedOwnerId);
        Assert.Same(expected, actual);
    }
}
