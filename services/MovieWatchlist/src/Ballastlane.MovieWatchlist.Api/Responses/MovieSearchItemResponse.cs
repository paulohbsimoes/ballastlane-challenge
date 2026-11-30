namespace Ballastlane.MovieWatchlist.Api.Responses;

public sealed record MovieSearchItemResponse(string Title, string ImdbId, int? Year, string? PosterUrl, string? Director);
