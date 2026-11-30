using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Tests.Domain;

public sealed class WatchlistEntryTests
{
    private static WatchlistEntry Create(string? title = "Movie", string? imdbId = null) =>
        WatchlistEntry.Create(Guid.NewGuid(), Guid.NewGuid(), title, imdbId, DateTimeOffset.UtcNow);

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" \t\r\n")]
    public void Empty_titles_are_invalid(string? title) =>
        Assert.Equal("title", Assert.Throws<ArgumentException>(() => Create(title)).ParamName);

    [Theory]
    [InlineData(1)]
    [InlineData(200)]
    public void Title_length_is_measured_after_trimming(int length)
    {
        var title = new string('x', length);
        Assert.Equal(title, Create($" \t{title}\r\n").Title);
    }

    [Fact]
    public void Overlong_title_is_invalid() =>
        Assert.Equal("title", Assert.Throws<ArgumentException>(() => Create(" " + new string('x', 201) + " ")).ParamName);

    [Fact]
    public void Title_preserves_case_and_internal_whitespace() =>
        Assert.Equal("a Movie\t  TITLE", Create("  a Movie\t  TITLE  ").Title);

    [Theory]
    [InlineData(null)]
    [InlineData("tt1234567")]
    [InlineData("tt1234567890")]
    public void Valid_imdb_ids_are_preserved_and_new_entries_are_planned(string? imdbId)
    {
        var entry = Create(imdbId: imdbId);
        Assert.Equal(imdbId, entry.ImdbId);
        Assert.Equal(WatchlistStatus.Planned, entry.Status);
    }

    [Theory]
    [InlineData("")]
    [InlineData("tt123456")]
    [InlineData("tt12345678901")]
    [InlineData("TT1234567")]
    [InlineData("tt１２３４５６７")]
    [InlineData("tt123456a")]
    [InlineData(" tt1234567")]
    [InlineData("tt1234567 ")]
    [InlineData("tt123 4567")]
    public void Invalid_imdb_ids_are_rejected(string imdbId) =>
        Assert.Equal("imdbId", Assert.Throws<ArgumentException>(() => Create(imdbId: imdbId)).ParamName);

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Empty_identities_are_rejected_on_creation_and_rehydration(bool emptyId)
    {
        var id = emptyId ? Guid.Empty : Guid.NewGuid();
        var ownerId = emptyId ? Guid.NewGuid() : Guid.Empty;
        var field = emptyId ? "id" : "ownerId";
        Assert.Equal(field, Assert.Throws<ArgumentException>(() => WatchlistEntry.Create(id, ownerId, "Movie", null, DateTimeOffset.UtcNow)).ParamName);
        Assert.Equal(field, Assert.Throws<ArgumentException>(() => WatchlistEntry.Rehydrate(id, ownerId, "Movie", WatchlistStatus.Watched, null, DateTimeOffset.UtcNow)).ParamName);
    }

    [Theory]
    [InlineData("planned")]
    [InlineData("watched")]
    public void Rehydration_preserves_persisted_values_and_normalizes_time_to_utc(string status)
    {
        var id = Guid.NewGuid();
        var ownerId = Guid.NewGuid();
        var createdAt = new DateTimeOffset(2026, 11, 29, 12, 0, 0, TimeSpan.FromHours(-3));
        var entry = WatchlistEntry.Rehydrate(id, ownerId, "Movie", status, "tt1234567", createdAt);
        Assert.Equal(id, entry.Id);
        Assert.Equal(ownerId, entry.OwnerId);
        Assert.Equal("Movie", entry.Title);
        Assert.Equal(status, entry.Status);
        Assert.Equal("tt1234567", entry.ImdbId);
        Assert.Equal(createdAt, entry.CreatedAt);
        Assert.Equal(TimeSpan.Zero, entry.CreatedAt.Offset);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Planned")]
    [InlineData(" watched ")]
    [InlineData("other")]
    public void Invalid_status_leaves_update_unchanged_and_cannot_be_rehydrated(string? status)
    {
        var entry = Create();
        Assert.Equal("status", Assert.Throws<ArgumentException>(() => entry.Update("Changed", status)).ParamName);
        Assert.Equal("Movie", entry.Title);
        Assert.Equal(WatchlistStatus.Planned, entry.Status);
        Assert.Equal("status", Assert.Throws<ArgumentException>(() => WatchlistEntry.Rehydrate(entry.Id, entry.OwnerId, entry.Title, status, entry.ImdbId, entry.CreatedAt)).ParamName);
    }

    [Fact]
    public void Invalid_title_leaves_update_unchanged()
    {
        var entry = Create();
        Assert.Throws<ArgumentException>(() => entry.Update(" ", WatchlistStatus.Watched));
        Assert.Equal("Movie", entry.Title);
        Assert.Equal(WatchlistStatus.Planned, entry.Status);
    }

    [Fact]
    public void Updates_allow_both_transitions_and_same_state_without_changing_immutable_fields()
    {
        var entry = Create(imdbId: "tt1234567");
        var immutable = (entry.Id, entry.OwnerId, entry.ImdbId, entry.CreatedAt);
        foreach (var status in new[] { WatchlistStatus.Planned, WatchlistStatus.Watched, WatchlistStatus.Watched, WatchlistStatus.Planned })
        {
            entry.Update(" New  Title ", status);
            Assert.Equal("New  Title", entry.Title);
            Assert.Equal(status, entry.Status);
            Assert.Equal(immutable, (entry.Id, entry.OwnerId, entry.ImdbId, entry.CreatedAt));
        }
    }

    [Fact]
    public void Creation_time_is_required()
    {
        Assert.Equal("createdAt", Assert.Throws<ArgumentException>(() => WatchlistEntry.Create(Guid.NewGuid(), Guid.NewGuid(), "Movie", null, default)).ParamName);
        Assert.Equal("createdAt", Assert.Throws<ArgumentException>(() => WatchlistEntry.Rehydrate(Guid.NewGuid(), Guid.NewGuid(), "Movie", WatchlistStatus.Planned, null, default)).ParamName);
    }

    [Fact]
    public void Rehydration_enforces_title_and_imdb_rules()
    {
        var id = Guid.NewGuid();
        var ownerId = Guid.NewGuid();
        Assert.Throws<ArgumentException>(() => WatchlistEntry.Rehydrate(id, ownerId, " ", WatchlistStatus.Planned, null, DateTimeOffset.UtcNow));
        Assert.Throws<ArgumentException>(() => WatchlistEntry.Rehydrate(id, ownerId, "Movie", WatchlistStatus.Planned, "bad", DateTimeOffset.UtcNow));
    }
}
