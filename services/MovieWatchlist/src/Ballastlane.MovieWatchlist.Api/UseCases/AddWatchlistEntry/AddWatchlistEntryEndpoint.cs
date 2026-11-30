using System.Security.Claims;
using Ballastlane.MovieWatchlist.Api.Responses;
using Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry;

namespace Ballastlane.MovieWatchlist.Api.UseCases.AddWatchlistEntry;

public static class AddWatchlistEntryEndpoint
{
    public static RouteHandlerBuilder MapAddWatchlistEntryEndpoint(this RouteGroupBuilder group) =>
        group.MapPost("", async (Request request, ClaimsPrincipal user, AddWatchlistEntryUseCase useCase, CancellationToken cancellationToken) =>
        {
            var result = await useCase.ExecuteAsync(Guid.Parse(user.FindFirst("sub")!.Value), request, cancellationToken);
            if (result.Errors is not null) return Results.ValidationProblem(result.Errors);
            if (result.Duplicate) return Results.Problem(statusCode: StatusCodes.Status409Conflict, title: "This IMDb movie is already in your watchlist.");
            return Results.Json(WatchlistEntryResponse.From(result.Entry!), statusCode: StatusCodes.Status201Created);
        })
        .WithSummary("Add a movie to the watchlist")
        .Produces<WatchlistEntryResponse>(StatusCodes.Status201Created)
        .ProducesValidationProblem()
        .Produces(StatusCodes.Status401Unauthorized)
        .ProducesProblem(StatusCodes.Status409Conflict);
}
