using System.Security.Claims;
using Ballastlane.MovieWatchlist.Api.Responses;
using Ballastlane.MovieWatchlist.Application.UseCases.UpdateWatchlistEntry;

namespace Ballastlane.MovieWatchlist.Api.UseCases.UpdateWatchlistEntry;

public static class UpdateWatchlistEntryEndpoint
{
    public static RouteHandlerBuilder MapUpdateWatchlistEntryEndpoint(this RouteGroupBuilder group) =>
        group.MapPut("/{id}", async (string id, Request request, ClaimsPrincipal user, UpdateWatchlistEntryUseCase useCase, CancellationToken cancellationToken) =>
        {
            if (!Guid.TryParse(id, out var entryId) || entryId == Guid.Empty)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["id"] = ["Entry ID must be a valid nonempty UUID."] });

            var result = await useCase.ExecuteAsync(Guid.Parse(user.FindFirst("sub")!.Value), entryId, request, cancellationToken);
            if (result.Errors is not null) return Results.ValidationProblem(result.Errors);
            if (result.NotFound) return Results.Problem(statusCode: StatusCodes.Status404NotFound, title: "Watchlist entry was not found.");
            return Results.Ok(WatchlistEntryResponse.From(result.Entry!));
        })
        .WithSummary("Update a watchlist entry's title and status")
        .Produces<WatchlistEntryResponse>(StatusCodes.Status200OK)
        .ProducesValidationProblem()
        .Produces(StatusCodes.Status401Unauthorized)
        .ProducesProblem(StatusCodes.Status404NotFound);
}
