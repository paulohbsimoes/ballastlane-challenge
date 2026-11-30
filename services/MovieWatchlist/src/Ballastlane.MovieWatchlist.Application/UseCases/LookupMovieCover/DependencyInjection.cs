using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Application.UseCases.LookupMovieCover;

public static class DependencyInjection
{
    public static IServiceCollection AddLookupMovieCoverUseCase(this IServiceCollection services) =>
        services.AddScoped<LookupMovieCoverUseCase>();
}
