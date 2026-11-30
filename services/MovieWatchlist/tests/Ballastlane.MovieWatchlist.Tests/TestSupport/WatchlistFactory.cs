using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal sealed class WatchlistFactory(Dictionary<string, string?>? overrides = null)
    : WebApplicationFactory<Ballastlane.MovieWatchlist.Api.Program>
{
    internal const string Issuer = "watchlist-test-issuer";
    internal const string Audience = "watchlist-test-audience";
    internal static readonly byte[] Key = Enumerable.Range(1, 64).Select(i => (byte)i).ToArray();
    public string DatabasePath { get; } = Path.Combine(Path.GetTempPath(), $"watchlist-{Guid.NewGuid():N}.db");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Production");
        var settings = new Dictionary<string, string?>
        {
            ["Auth:Jwt:Issuer"] = Issuer,
            ["Auth:Jwt:Audience"] = Audience,
            ["Auth:Jwt:SigningKeyBase64"] = Convert.ToBase64String(Key),
            ["ConnectionStrings:AppDb"] = $"Data Source={DatabasePath};Pooling=False",
            ["Omdb:ApiKey"] = ""
        };
        foreach (var pair in overrides ?? []) settings[pair.Key] = pair.Value;
        foreach (var pair in settings) builder.UseSetting(pair.Key, pair.Value);
        builder.ConfigureLogging(logging => logging.ClearProviders());
        builder.ConfigureServices(services =>
        {
            services.AddDataProtection().UseEphemeralDataProtectionProvider();
            services.AddSingleton<IStartupFilter, TestRoutes>();
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && File.Exists(DatabasePath)) File.Delete(DatabasePath);
    }
}
