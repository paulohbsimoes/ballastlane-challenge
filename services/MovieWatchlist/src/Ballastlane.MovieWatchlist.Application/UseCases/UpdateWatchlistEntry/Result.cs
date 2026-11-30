using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Application.UseCases.UpdateWatchlistEntry;

public sealed record Result(WatchlistEntry? Entry, bool NotFound, Dictionary<string, string[]>? Errors);
