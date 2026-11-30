namespace Ballastlane.MovieWatchlist.Application.UseCases.UpdateWatchlistEntry;

public sealed record Request(string? Title, string? Status, int? Year = null, string? Director = null, string? PosterUrl = null);
