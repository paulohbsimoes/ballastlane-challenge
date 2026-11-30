using Ballastlane.Auth.Application.UseCases.Login;

namespace Ballastlane.Auth.Api.UseCases.Login;

public static class LoginEndpoint
{
    public static RouteHandlerBuilder MapLoginEndpoint(this RouteGroupBuilder group) =>
        group.MapPost("/login", async (Request request, LoginUseCase useCase, CancellationToken cancellationToken) =>
        {
            var result = await useCase.ExecuteAsync(request, cancellationToken);
            if (result.InvalidInput) return Results.Problem(result.Error, statusCode: StatusCodes.Status400BadRequest);
            if (!result.Succeeded) return Results.Problem("Email or password is invalid.", statusCode: StatusCodes.Status401Unauthorized);
            return Results.Ok(new { accessToken = result.AccessToken, tokenType = "Bearer", expiresIn = result.ExpiresIn });
        }).AllowAnonymous();
}
