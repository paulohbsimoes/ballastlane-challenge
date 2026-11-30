using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Application.UseCases.ListWatchlistEntries;

public static class DependencyInjection
{
    public static IServiceCollection AddListWatchlistEntriesUseCase(this IServiceCollection services) =>
        services.AddScoped<ListWatchlistEntriesUseCase>();
}
