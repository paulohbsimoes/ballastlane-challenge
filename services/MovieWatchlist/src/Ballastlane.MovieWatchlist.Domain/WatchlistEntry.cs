namespace Ballastlane.MovieWatchlist.Domain;

public sealed class WatchlistEntry
{
    public Guid Id { get; }
    public Guid OwnerId { get; }
    public string Title { get; private set; }
    public string Status { get; private set; }
    public string? ImdbId { get; }
    public DateTimeOffset CreatedAt { get; }

    private WatchlistEntry(Guid id, Guid ownerId, string? title, string? status, string? imdbId, DateTimeOffset createdAt)
    {
        Id = id != Guid.Empty ? id : throw new ArgumentException("Entry ID is required.", nameof(id));
        OwnerId = ownerId != Guid.Empty ? ownerId : throw new ArgumentException("Owner ID is required.", nameof(ownerId));
        Title = NormalizeTitle(title);
        Status = WatchlistStatus.Validate(status);
        ImdbId = ValidateImdbId(imdbId);
        CreatedAt = createdAt != default ? createdAt.ToUniversalTime() : throw new ArgumentException("Creation time is required.", nameof(createdAt));
    }

    public static WatchlistEntry Create(Guid id, Guid ownerId, string? title, string? imdbId, DateTimeOffset createdAt) =>
        new(id, ownerId, title, WatchlistStatus.Planned, imdbId, createdAt);

    public static WatchlistEntry Rehydrate(Guid id, Guid ownerId, string? title, string? status, string? imdbId, DateTimeOffset createdAt) =>
        new(id, ownerId, title, status, imdbId, createdAt);

    public void Update(string? title, string? status)
    {
        var normalizedTitle = NormalizeTitle(title);
        var validatedStatus = WatchlistStatus.Validate(status);
        Title = normalizedTitle;
        Status = validatedStatus;
    }

    public static string NormalizeTitle(string? title)
    {
        var normalized = title?.Trim();
        return normalized is { Length: >= 1 and <= 200 }
            ? normalized
            : throw new ArgumentException("Title must contain 1 to 200 characters after trimming.", nameof(title));
    }

    public static string? ValidateImdbId(string? imdbId)
    {
        if (imdbId is null) return null;
        if (imdbId.Length is < 9 or > 12 || !imdbId.StartsWith("tt", StringComparison.Ordinal) ||
            imdbId.AsSpan(2).ContainsAnyExceptInRange('0', '9'))
            throw new ArgumentException("IMDb ID must be tt followed by 7 to 10 ASCII digits.", nameof(imdbId));
        return imdbId;
    }
}
