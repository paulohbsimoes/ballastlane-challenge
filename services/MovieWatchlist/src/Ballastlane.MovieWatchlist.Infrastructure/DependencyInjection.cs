using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Infrastructure.Movies;
using Ballastlane.MovieWatchlist.Infrastructure.Persistence;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton(new SqliteDatabase(configuration.GetConnectionString("AppDb") ?? ""));
        services.AddScoped<IWatchlistRepository, SqliteWatchlistRepository>();
        services.AddOmdbMovieSearch(configuration);
        return services;
    }
}
