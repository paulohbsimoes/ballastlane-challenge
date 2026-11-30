using Ballastlane.MovieWatchlist.Api.Responses;
using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Application.UseCases.SearchMovies;

namespace Ballastlane.MovieWatchlist.Api.UseCases.SearchMovies;

public static class SearchMoviesEndpoint
{
    public static RouteHandlerBuilder MapSearchMoviesEndpoint(this RouteGroupBuilder group) =>
        group.MapGet("/search", async (string? title, string? page, SearchMoviesUseCase useCase, CancellationToken cancellationToken) =>
        {
            var result = await useCase.ExecuteAsync(new Request(title, page), cancellationToken);
            if (result.Errors is not null) return Results.ValidationProblem(result.Errors);
            if (result.Failure is not null)
            {
                return result.Failure switch
                {
                    MovieSearchFailure.ServiceUnavailable => Results.Problem(
                        statusCode: StatusCodes.Status503ServiceUnavailable,
                        title: "Movie search service is currently unavailable."),
                    MovieSearchFailure.Timeout => Results.Problem(
                        statusCode: StatusCodes.Status504GatewayTimeout,
                        title: "Movie search request timed out."),
                    _ => Results.Problem(
                        statusCode: StatusCodes.Status502BadGateway,
                        title: "Movie search provider returned an invalid response.")
                };
            }

            var items = result.Items!.Select(i => new MovieSearchItemResponse(i.Title, i.ImdbId, i.Year, i.PosterUrl, i.Director)).ToArray();
            return Results.Ok(new MovieSearchResponse(items, result.Page, result.TotalResults));
        })
        .WithSummary("Search movies via OMDb")
        .Produces<MovieSearchResponse>(StatusCodes.Status200OK)
        .ProducesValidationProblem()
        .Produces(StatusCodes.Status401Unauthorized)
        .ProducesProblem(StatusCodes.Status502BadGateway)
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable)
        .ProducesProblem(StatusCodes.Status504GatewayTimeout);
}
