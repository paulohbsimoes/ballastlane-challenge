using System.Security.Claims;
using Ballastlane.MovieWatchlist.Application.UseCases.DeleteWatchlistEntry;

namespace Ballastlane.MovieWatchlist.Api.UseCases.DeleteWatchlistEntry;

public static class DeleteWatchlistEntryEndpoint
{
    public static RouteHandlerBuilder MapDeleteWatchlistEntryEndpoint(this RouteGroupBuilder group) =>
        group.MapDelete("/{id}", async (string id, ClaimsPrincipal user, DeleteWatchlistEntryUseCase useCase, CancellationToken cancellationToken) =>
        {
            if (!Guid.TryParse(id, out var entryId) || entryId == Guid.Empty)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["id"] = ["Entry ID must be a valid nonempty UUID."] });

            var deleted = await useCase.ExecuteAsync(Guid.Parse(user.FindFirst("sub")!.Value), entryId, cancellationToken);
            return deleted
                ? Results.NoContent()
                : Results.Problem(statusCode: StatusCodes.Status404NotFound, title: "Watchlist entry was not found.");
        })
        .WithSummary("Remove a movie from the watchlist")
        .Produces(StatusCodes.Status204NoContent)
        .ProducesValidationProblem()
        .Produces(StatusCodes.Status401Unauthorized)
        .ProducesProblem(StatusCodes.Status404NotFound);
}
