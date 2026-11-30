namespace Ballastlane.MovieWatchlist.Domain;

public static class WatchlistStatus
{
    public const string Planned = "planned";
    public const string Watched = "watched";

    public static string Validate(string? status) => status is Planned or Watched
        ? status
        : throw new ArgumentException("Status must be planned or watched.", nameof(status));
}
