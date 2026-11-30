using Ballastlane.Auth.Application.UseCases.RegisterUser;

namespace Ballastlane.Auth.Api.UseCases.RegisterUser;

public static class RegisterUserEndpoint
{
    public static RouteHandlerBuilder MapRegisterUserEndpoint(this RouteGroupBuilder group) =>
        group.MapPost("/register", async (Request request, RegisterUserUseCase useCase, CancellationToken cancellationToken) =>
        {
            var result = await useCase.ExecuteAsync(request, cancellationToken);
            if (result.Duplicate) return Results.Problem("An account with this email already exists.", statusCode: StatusCodes.Status409Conflict);
            if (!result.Succeeded) return Results.Problem(result.Error, statusCode: StatusCodes.Status400BadRequest);
            return Results.Created("/api/auth/me", result.User);
        }).AllowAnonymous();
}
