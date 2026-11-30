namespace Ballastlane.MovieWatchlist.Application.Ports.Movies;

public sealed record MovieSearchItem(string Title, string ImdbId, int? Year = null, string? PosterUrl = null, string? Director = null);
