using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Infrastructure.Movies;

public static class DependencyInjection
{
    public static IServiceCollection AddOmdbMovieSearch(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton(new OmdbSettings(configuration["Omdb:ApiKey"], TimeSpan.FromSeconds(10)));
        services.AddHttpClient<IMovieSearchProvider, OmdbMovieSearchProvider>(client =>
        {
            client.BaseAddress = new Uri("https://www.omdbapi.com/");
            client.Timeout = Timeout.InfiniteTimeSpan;
        }).RemoveAllLoggers();
        return services;
    }
}
