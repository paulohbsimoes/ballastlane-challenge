using Ballastlane.MovieWatchlist.Api.Responses;
using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Application.UseCases.LookupMovieCover;

namespace Ballastlane.MovieWatchlist.Api.UseCases.LookupMovieCover;

public static class LookupMovieCoverEndpoint
{
    public static RouteHandlerBuilder MapLookupMovieCoverEndpoint(this RouteGroupBuilder group) =>
        group.MapGet("/cover", async (string? title, string? year, LookupMovieCoverUseCase useCase, CancellationToken cancellationToken) =>
        {
            var result = await useCase.ExecuteAsync(new Request(title, year), cancellationToken);
            if (result.Errors is not null) return Results.ValidationProblem(result.Errors);
            if (result.Failure is not null)
            {
                return result.Failure switch
                {
                    MovieSearchFailure.ServiceUnavailable => Results.Problem(
                        statusCode: StatusCodes.Status503ServiceUnavailable,
                        title: "Movie cover lookup is currently unavailable."),
                    MovieSearchFailure.Timeout => Results.Problem(
                        statusCode: StatusCodes.Status504GatewayTimeout,
                        title: "Movie cover lookup timed out."),
                    _ => Results.Problem(
                        statusCode: StatusCodes.Status502BadGateway,
                        title: "Movie cover provider returned an invalid response.")
                };
            }

            return Results.Ok(new MovieCoverResponse(
                result.Details?.PosterUrl,
                result.Details?.Year,
                result.Details?.Director));
        })
        .WithSummary("Look up a movie cover and metadata by title and optional year")
        .Produces<MovieCoverResponse>(StatusCodes.Status200OK)
        .ProducesValidationProblem()
        .Produces(StatusCodes.Status401Unauthorized)
        .ProducesProblem(StatusCodes.Status502BadGateway)
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable)
        .ProducesProblem(StatusCodes.Status504GatewayTimeout);
}
