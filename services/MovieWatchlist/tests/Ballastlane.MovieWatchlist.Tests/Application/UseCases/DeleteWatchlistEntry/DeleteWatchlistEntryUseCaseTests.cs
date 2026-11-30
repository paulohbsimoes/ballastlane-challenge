using Ballastlane.MovieWatchlist.Application.UseCases.DeleteWatchlistEntry;
using Ballastlane.MovieWatchlist.Tests.TestSupport;

namespace Ballastlane.MovieWatchlist.Tests.Application.UseCases.DeleteWatchlistEntry;

public sealed class DeleteWatchlistEntryUseCaseTests
{
    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Delegates_owner_and_entry_id_to_repository(bool deleted)
    {
        var owner = Guid.NewGuid();
        var id = Guid.NewGuid();
        var entries = new RecordingEntries { DeletedResult = deleted };

        var actual = await new DeleteWatchlistEntryUseCase(entries).ExecuteAsync(owner, id, default);

        Assert.Equal(deleted, actual);
        Assert.Equal((owner, id), entries.Deleted);
    }
}
