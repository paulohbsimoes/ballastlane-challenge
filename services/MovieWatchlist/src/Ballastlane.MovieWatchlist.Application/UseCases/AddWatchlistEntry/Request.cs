namespace Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry;

public sealed record Request(
    string? Title,
    string? ImdbId,
    int? Year = null,
    string? Director = null,
    string? PosterUrl = null);
