using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.Auth.Application.UseCases.RegisterUser;

public static class DependencyInjection
{
    public static IServiceCollection AddRegisterUserUseCase(this IServiceCollection services) =>
        services.AddScoped<RegisterUserUseCase>();
}
