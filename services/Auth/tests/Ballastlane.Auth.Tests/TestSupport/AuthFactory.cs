using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using System.Text;

namespace Ballastlane.Auth.Tests.TestSupport;

internal sealed class AuthFactory : WebApplicationFactory<Ballastlane.Auth.Api.Program>
{
    public string DatabasePath { get; } = Path.Combine(Path.GetTempPath(), $"auth-{Guid.NewGuid():N}.db");
    private readonly Dictionary<string, string?> previous;
    private readonly Dictionary<string, string?>? overrides;

    public AuthFactory(Dictionary<string, string?>? overrides = null)
    {
        this.overrides = overrides;
        previous = SetTestEnvironment();
    }

    private Dictionary<string, string?> SetTestEnvironment()
    {
        var keys = new[] { "ConnectionStrings__AppDb", "Auth__Jwt__Issuer", "Auth__Jwt__Audience", "Auth__Jwt__SigningKeyBase64" };
        var old = keys.ToDictionary(key => key, Environment.GetEnvironmentVariable);
        Environment.SetEnvironmentVariable(keys[0], $"Data Source={DatabasePath};Pooling=False");
        Environment.SetEnvironmentVariable(keys[1], "test-issuer");
        Environment.SetEnvironmentVariable(keys[2], "test-audience");
        Environment.SetEnvironmentVariable(keys[3], Convert.ToBase64String(Encoding.UTF8.GetBytes("test-signing-secret-longer-than-32-bytes")));
        return old;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        foreach (var pair in overrides ?? []) builder.UseSetting(pair.Key, pair.Value);
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (!disposing) return;
        foreach (var (key, value) in previous) Environment.SetEnvironmentVariable(key, value);
        SqliteConnection.ClearAllPools();
        if (File.Exists(DatabasePath)) File.Delete(DatabasePath);
    }
}
