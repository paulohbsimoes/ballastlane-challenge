using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry;

public static class DependencyInjection
{
    public static IServiceCollection AddAddWatchlistEntryUseCase(this IServiceCollection services) =>
        services.AddScoped<AddWatchlistEntryUseCase>();
}
