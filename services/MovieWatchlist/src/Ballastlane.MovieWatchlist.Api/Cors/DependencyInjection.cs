namespace Ballastlane.MovieWatchlist.Api.Cors;

public static class DependencyInjection
{
    public static CorsSettings AddConfiguredCors(this IServiceCollection services, IConfiguration configuration)
    {
        var settings = new CorsSettings(configuration);
        if (!settings.IsEnabled) return settings;

        services.AddCors(options =>
        {
            options.AddPolicy(CorsSettings.PolicyName, policy =>
            {
                policy.WithOrigins([.. settings.AllowedOrigins])
                    .WithMethods("GET", "POST", "PUT", "DELETE")
                    .WithHeaders("Authorization", "Content-Type");
            });
        });

        return settings;
    }

    public static WebApplication UseConfiguredCors(this WebApplication app, CorsSettings settings)
    {
        if (settings.IsEnabled) app.UseCors(CorsSettings.PolicyName);
        return app;
    }
}
