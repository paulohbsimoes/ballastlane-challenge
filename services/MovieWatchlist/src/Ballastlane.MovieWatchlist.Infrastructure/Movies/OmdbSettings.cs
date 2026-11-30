namespace Ballastlane.MovieWatchlist.Infrastructure.Movies;

public sealed class OmdbSettings(string? apiKey, TimeSpan? timeout = null)
{
    public string? ApiKey { get; } = string.IsNullOrWhiteSpace(apiKey) ? null : apiKey;
    public TimeSpan Timeout { get; } = timeout ?? TimeSpan.FromSeconds(10);
}
