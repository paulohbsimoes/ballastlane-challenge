using Ballastlane.Auth.Application.UseCases.GetCurrentUser;
using System.Security.Claims;

namespace Ballastlane.Auth.Api.UseCases.GetCurrentUser;

public static class GetCurrentUserEndpoint
{
    public static RouteHandlerBuilder MapGetCurrentUserEndpoint(this RouteGroupBuilder group) =>
        group.MapGet("/me", async (ClaimsPrincipal principal, GetCurrentUserUseCase useCase, CancellationToken cancellationToken) =>
        {
            if (!Guid.TryParse(principal.FindFirstValue("sub"), out var id)) return Results.Unauthorized();
            var user = await useCase.ExecuteAsync(id, cancellationToken);
            return user is null ? Results.Unauthorized() : Results.Ok(user);
        }).RequireAuthorization();
}
