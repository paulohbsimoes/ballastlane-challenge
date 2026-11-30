using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Application.UseCases.SearchMovies;

public static class DependencyInjection
{
    public static IServiceCollection AddSearchMoviesUseCase(this IServiceCollection services) =>
        services.AddScoped<SearchMoviesUseCase>();
}
