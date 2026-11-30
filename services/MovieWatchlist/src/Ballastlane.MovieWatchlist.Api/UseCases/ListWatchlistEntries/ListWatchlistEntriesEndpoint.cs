using System.Security.Claims;
using Ballastlane.MovieWatchlist.Api.Responses;
using Ballastlane.MovieWatchlist.Application.UseCases.ListWatchlistEntries;

namespace Ballastlane.MovieWatchlist.Api.UseCases.ListWatchlistEntries;

public static class ListWatchlistEntriesEndpoint
{
    public static RouteHandlerBuilder MapListWatchlistEntriesEndpoint(this RouteGroupBuilder group) =>
        group.MapGet("", async (ClaimsPrincipal user, ListWatchlistEntriesUseCase useCase, CancellationToken cancellationToken) =>
        {
            var entries = await useCase.ExecuteAsync(Guid.Parse(user.FindFirst("sub")!.Value), cancellationToken);
            return Results.Ok(entries.Select(WatchlistEntryResponse.From));
        })
        .WithSummary("List the authenticated user's watchlist")
        .Produces<IReadOnlyList<WatchlistEntryResponse>>(StatusCodes.Status200OK)
        .Produces(StatusCodes.Status401Unauthorized);
}
