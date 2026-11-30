namespace Ballastlane.MovieWatchlist.Domain;

public sealed class WatchlistEntry
{
    public const int MinYear = 1888;
    public const int MaxYear = 2100;
    public const int MaxDirectorLength = 200;
    public const int MaxPosterUrlLength = 2048;

    public Guid Id { get; }
    public Guid OwnerId { get; }
    public string Title { get; private set; }
    public string Status { get; private set; }
    public string? ImdbId { get; }
    public DateTimeOffset CreatedAt { get; }
    public int? Year { get; private set; }
    public string? Director { get; private set; }
    public string? PosterUrl { get; private set; }

    private WatchlistEntry(
        Guid id,
        Guid ownerId,
        string? title,
        string? status,
        string? imdbId,
        DateTimeOffset createdAt,
        int? year,
        string? director,
        string? posterUrl)
    {
        Id = id != Guid.Empty ? id : throw new ArgumentException("Entry ID is required.", nameof(id));
        OwnerId = ownerId != Guid.Empty ? ownerId : throw new ArgumentException("Owner ID is required.", nameof(ownerId));
        Title = NormalizeTitle(title);
        Status = WatchlistStatus.Validate(status);
        ImdbId = ValidateImdbId(imdbId);
        CreatedAt = createdAt != default ? createdAt.ToUniversalTime() : throw new ArgumentException("Creation time is required.", nameof(createdAt));
        Year = ValidateYear(year);
        Director = NormalizeDirector(director);
        PosterUrl = ValidatePosterUrl(posterUrl);
    }

    public static WatchlistEntry Create(
        Guid id,
        Guid ownerId,
        string? title,
        string? imdbId,
        DateTimeOffset createdAt,
        int? year = null,
        string? director = null,
        string? posterUrl = null) =>
        new(id, ownerId, title, WatchlistStatus.Planned, imdbId, createdAt, year, director, posterUrl);

    public static WatchlistEntry Rehydrate(
        Guid id,
        Guid ownerId,
        string? title,
        string? status,
        string? imdbId,
        DateTimeOffset createdAt,
        int? year = null,
        string? director = null,
        string? posterUrl = null) =>
        new(id, ownerId, title, status, imdbId, createdAt, year, director, posterUrl);

    public void Update(string? title, string? status, int? year = null, string? director = null, string? posterUrl = null)
    {
        var normalizedTitle = NormalizeTitle(title);
        var validatedStatus = WatchlistStatus.Validate(status);
        var validatedYear = ValidateYear(year);
        var normalizedDirector = NormalizeDirector(director);
        var validatedPosterUrl = ValidatePosterUrl(posterUrl);
        Title = normalizedTitle;
        Status = validatedStatus;
        Year = validatedYear;
        Director = normalizedDirector;
        PosterUrl = validatedPosterUrl;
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

    public static int? ValidateYear(int? year)
    {
        if (year is null) return null;
        if (year is < MinYear or > MaxYear)
            throw new ArgumentException($"Year must be a whole number between {MinYear} and {MaxYear}.", nameof(year));
        return year;
    }

    public static string? NormalizeDirector(string? director)
    {
        var normalized = director?.Trim();
        if (string.IsNullOrEmpty(normalized)) return null;
        if (normalized.Length > MaxDirectorLength)
            throw new ArgumentException($"Director must be at most {MaxDirectorLength} characters.", nameof(director));
        return normalized;
    }

    public static string? ValidatePosterUrl(string? posterUrl)
    {
        var normalized = posterUrl?.Trim();
        if (string.IsNullOrEmpty(normalized)) return null;
        if (normalized.Length > MaxPosterUrlLength ||
            !Uri.TryCreate(normalized, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
            throw new ArgumentException($"Poster URL must be a valid HTTP or HTTPS URL up to {MaxPosterUrlLength} characters.", nameof(posterUrl));
        return normalized;
    }
}
