using Microsoft.OpenApi;

namespace Ballastlane.MovieWatchlist.Api.Swagger;

internal static class DependencyInjection
{
    public static IServiceCollection AddSwaggerDocumentation(this IServiceCollection services)
    {
        services.AddEndpointsApiExplorer();
        services.AddSwaggerGen(options =>
        {
            options.SwaggerDoc("v1", new OpenApiInfo
            {
                Title = "MovieWatchlist API",
                Version = "v1",
                Description = "Authenticated movie search (OMDb) and personal watchlist management."
            });
            options.CustomSchemaIds(type =>
                type.FullName?.Replace("Ballastlane.MovieWatchlist.", "", StringComparison.Ordinal).Replace('+', '.'));
            options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
            {
                Name = "Authorization",
                Type = SecuritySchemeType.Http,
                Scheme = "bearer",
                BearerFormat = "JWT",
                In = ParameterLocation.Header,
                Description = "Paste the JWT accessToken issued by AuthApi POST /api/auth/login."
            });
            options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
            {
                [new OpenApiSecuritySchemeReference("Bearer", document)] = []
            });
        });
        return services;
    }

    public static WebApplication UseSwaggerDocumentation(this WebApplication app)
    {
        if (app.Environment.IsDevelopment())
        {
            app.UseSwagger();
            app.UseSwaggerUI(options =>
            {
                options.SwaggerEndpoint("/swagger/v1/swagger.json", "MovieWatchlist API v1");
                options.DisplayRequestDuration();
            });
        }
        return app;
    }
}
