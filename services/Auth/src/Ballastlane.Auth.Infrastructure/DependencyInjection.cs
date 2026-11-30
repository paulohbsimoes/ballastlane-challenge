using Ballastlane.Auth.Application.Ports.Auth;
using Ballastlane.Auth.Infrastructure.Auth;
using Ballastlane.Auth.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.Auth.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("AppDb")
            ?? throw new InvalidOperationException("ConnectionStrings:AppDb is required.");
        services.AddSingleton(new SqliteDatabase(connectionString));
        services.AddScoped<IUserRepository, SqliteUserRepository>();
        services.AddSingleton<IPasswordService, PlatformPasswordService>();
        services.AddSingleton<IAccessTokenIssuer, JwtAccessTokenIssuer>();
        return services;
    }
}
