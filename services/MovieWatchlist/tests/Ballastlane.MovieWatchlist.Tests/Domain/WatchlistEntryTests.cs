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

    [Theory]
    [InlineData(null)]
    [InlineData(1888)]
    [InlineData(1999)]
    [InlineData(2100)]
    public void Valid_years_are_accepted(int? year)
    {
        var entry = WatchlistEntry.Create(Guid.NewGuid(), Guid.NewGuid(), "Movie", null, DateTimeOffset.UtcNow, year: year);
        Assert.Equal(year, entry.Year);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1887)]
    [InlineData(2101)]
    public void Out_of_range_years_are_rejected(int year) =>
        Assert.Equal("year", Assert.Throws<ArgumentException>(() =>
            WatchlistEntry.Create(Guid.NewGuid(), Guid.NewGuid(), "Movie", null, DateTimeOffset.UtcNow, year: year)).ParamName);

    [Theory]
    [InlineData(null, null)]
    [InlineData("", null)]
    [InlineData(" \t\r\n", null)]
    [InlineData("  Denis Villeneuve  ", "Denis Villeneuve")]
    public void Director_is_trimmed_and_blank_becomes_null(string? input, string? expected)
    {
        var entry = WatchlistEntry.Create(Guid.NewGuid(), Guid.NewGuid(), "Arrival", null, DateTimeOffset.UtcNow, director: input);
        Assert.Equal(expected, entry.Director);
    }

    [Fact]
    public void Overlong_director_is_rejected() =>
        Assert.Equal("director", Assert.Throws<ArgumentException>(() =>
            WatchlistEntry.Create(Guid.NewGuid(), Guid.NewGuid(), "Movie", null, DateTimeOffset.UtcNow, director: new string('a', 201))).ParamName);

    [Theory]
    [InlineData(null, null)]
    [InlineData("", null)]
    [InlineData("   ", null)]
    [InlineData("  https://example.com/poster.jpg  ", "https://example.com/poster.jpg")]
    [InlineData("http://example.com/poster.jpg", "http://example.com/poster.jpg")]
    public void Valid_poster_urls_are_normalized(string? input, string? expected)
    {
        var entry = WatchlistEntry.Create(Guid.NewGuid(), Guid.NewGuid(), "Movie", null, DateTimeOffset.UtcNow, posterUrl: input);
        Assert.Equal(expected, entry.PosterUrl);
    }

    [Theory]
    [InlineData("N/A")]
    [InlineData("ftp://example.com/poster.jpg")]
    [InlineData("javascript:alert(1)")]
    [InlineData("/relative/poster.jpg")]
    public void Invalid_poster_urls_are_rejected(string posterUrl) =>
        Assert.Equal("posterUrl", Assert.Throws<ArgumentException>(() =>
            WatchlistEntry.Create(Guid.NewGuid(), Guid.NewGuid(), "Movie", null, DateTimeOffset.UtcNow, posterUrl: posterUrl)).ParamName);

    [Fact]
    public void Overlong_poster_url_is_rejected() =>
        Assert.Equal("posterUrl", Assert.Throws<ArgumentException>(() =>
            WatchlistEntry.Create(Guid.NewGuid(), Guid.NewGuid(), "Movie", null, DateTimeOffset.UtcNow, posterUrl: "https://example.com/" + new string('a', 2030))).ParamName);

    [Fact]
    public void Update_modifies_year_director_and_poster_url_atomically()
    {
        var entry = WatchlistEntry.Create(
            Guid.NewGuid(), Guid.NewGuid(), "The Matrix", "tt0133093", DateTimeOffset.UtcNow,
            year: 1999, director: "Lana Wachowski", posterUrl: "https://example.com/matrix.jpg");

        Assert.Equal("year", Assert.Throws<ArgumentException>(() => entry.Update("Changed", WatchlistStatus.Watched, year: 1800, director: "Someone", posterUrl: "https://example.com/new.jpg")).ParamName);
        Assert.Equal("posterUrl", Assert.Throws<ArgumentException>(() => entry.Update("Changed", WatchlistStatus.Watched, year: 1999, director: "Someone", posterUrl: "ftp://bad.example/a.jpg")).ParamName);
        Assert.Equal("The Matrix", entry.Title);
        Assert.Equal(1999, entry.Year);
        Assert.Equal("Lana Wachowski", entry.Director);
        Assert.Equal("https://example.com/matrix.jpg", entry.PosterUrl);

        entry.Update("The Matrix", WatchlistStatus.Watched, year: 1999, director: "  Lana Wachowski, Lilly Wachowski  ", posterUrl: "  https://example.com/updated.jpg  ");
        Assert.Equal(1999, entry.Year);
        Assert.Equal("Lana Wachowski, Lilly Wachowski", entry.Director);
        Assert.Equal("https://example.com/updated.jpg", entry.PosterUrl);

        entry.Update("The Matrix", WatchlistStatus.Planned, year: null, director: "   ", posterUrl: "   ");
        Assert.Null(entry.Year);
        Assert.Null(entry.Director);
        Assert.Null(entry.PosterUrl);
    }
}
