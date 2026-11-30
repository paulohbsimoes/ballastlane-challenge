using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Application.UseCases.UpdateWatchlistEntry;

public static class DependencyInjection
{
    public static IServiceCollection AddUpdateWatchlistEntryUseCase(this IServiceCollection services) =>
        services.AddScoped<UpdateWatchlistEntryUseCase>();
}
