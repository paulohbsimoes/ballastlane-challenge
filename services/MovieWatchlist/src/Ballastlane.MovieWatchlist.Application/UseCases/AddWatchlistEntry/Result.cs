using Ballastlane.MovieWatchlist.Domain;

namespace Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry;

public sealed record Result(WatchlistEntry? Entry, bool Duplicate, Dictionary<string, string[]>? Errors);
