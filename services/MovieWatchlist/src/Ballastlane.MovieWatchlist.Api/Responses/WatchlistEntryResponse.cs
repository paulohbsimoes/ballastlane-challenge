using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Api.Responses;

public sealed record WatchlistEntryResponse(Guid Id, string Title, string Status, string? ImdbId)
{
    public static WatchlistEntryResponse From(WatchlistEntry entry) =>
        new(entry.Id, entry.Title, entry.Status, entry.ImdbId);
}
