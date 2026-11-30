using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Application.UseCases.DeleteWatchlistEntry;

public static class DependencyInjection
{
    public static IServiceCollection AddDeleteWatchlistEntryUseCase(this IServiceCollection services) =>
        services.AddScoped<DeleteWatchlistEntryUseCase>();
}
