namespace Ballastlane.MovieWatchlist.Api.Responses;

public sealed record MovieSearchResponse(IReadOnlyList<MovieSearchItemResponse> Items, int Page, int TotalResults);
