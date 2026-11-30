using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.Auth.Application.UseCases.GetCurrentUser;

public static class DependencyInjection
{
    public static IServiceCollection AddGetCurrentUserUseCase(this IServiceCollection services) =>
        services.AddScoped<GetCurrentUserUseCase>();
}
