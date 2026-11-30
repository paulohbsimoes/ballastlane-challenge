using Ballastlane.MovieWatchlist.Api.Auth;
using Ballastlane.MovieWatchlist.Api.Cors;
using Ballastlane.MovieWatchlist.Api.Swagger;
using Ballastlane.MovieWatchlist.Api.UseCases.AddWatchlistEntry;
using Ballastlane.MovieWatchlist.Api.UseCases.DeleteWatchlistEntry;
using Ballastlane.MovieWatchlist.Api.UseCases.ListWatchlistEntries;
using Ballastlane.MovieWatchlist.Api.UseCases.LookupMovieCover;
using Ballastlane.MovieWatchlist.Api.UseCases.SearchMovies;
using Ballastlane.MovieWatchlist.Api.UseCases.UpdateWatchlistEntry;
using Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry;
using Ballastlane.MovieWatchlist.Application.UseCases.DeleteWatchlistEntry;
using Ballastlane.MovieWatchlist.Application.UseCases.ListWatchlistEntries;
using Ballastlane.MovieWatchlist.Application.UseCases.LookupMovieCover;
using Ballastlane.MovieWatchlist.Application.UseCases.SearchMovies;
using Ballastlane.MovieWatchlist.Application.UseCases.UpdateWatchlistEntry;
using Ballastlane.MovieWatchlist.Infrastructure;
using Ballastlane.MovieWatchlist.Infrastructure.Persistence;

namespace Ballastlane.MovieWatchlist.Api;

public class Program
{
    public static async Task Main(string[] args)
    {
        var builder = WebApplication.CreateBuilder(args);
        var corsSettings = builder.Services.AddConfiguredCors(builder.Configuration);
        builder.Services.AddInfrastructure(builder.Configuration);
        builder.Services.AddJwtBearerValidation(builder.Configuration);
        builder.Services.AddProblemDetails();
        builder.Services.AddSwaggerDocumentation();
        builder.Services.AddAddWatchlistEntryUseCase();
        builder.Services.AddListWatchlistEntriesUseCase();
        builder.Services.AddUpdateWatchlistEntryUseCase();
        builder.Services.AddDeleteWatchlistEntryUseCase();
        builder.Services.AddSearchMoviesUseCase();
        builder.Services.AddLookupMovieCoverUseCase();
        var app = builder.Build();
        await app.Services.GetRequiredService<SqliteDatabase>().InitializeAsync();
        app.UseExceptionHandler();
        app.UseStatusCodePages();
        app.UseSwaggerDocumentation();
        app.UseConfiguredCors(corsSettings);
        app.UseAuthentication();
        app.UseAuthorization();
        var watchlist = app.MapGroup("/api/watchlist").RequireAuthorization().WithTags("Watchlist");
        watchlist.MapAddWatchlistEntryEndpoint();
        watchlist.MapListWatchlistEntriesEndpoint();
        watchlist.MapUpdateWatchlistEntryEndpoint();
        watchlist.MapDeleteWatchlistEntryEndpoint();
        var movies = app.MapGroup("/api/movies").RequireAuthorization().WithTags("Movies");
        movies.MapSearchMoviesEndpoint();
        movies.MapLookupMovieCoverEndpoint();
        await app.RunAsync();
    }
}
