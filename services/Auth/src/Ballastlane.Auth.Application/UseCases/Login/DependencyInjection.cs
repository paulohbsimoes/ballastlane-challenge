using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.Auth.Application.UseCases.Login;

public static class DependencyInjection
{
    public static IServiceCollection AddLoginUseCase(this IServiceCollection services) =>
        services.AddScoped<LoginUseCase>();
}
