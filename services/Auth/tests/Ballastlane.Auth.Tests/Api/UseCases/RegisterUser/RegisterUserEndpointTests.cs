using System.Net;
using System.Net.Http.Json;
using Ballastlane.Auth.Tests.TestSupport;
using Microsoft.Data.Sqlite;

namespace Ballastlane.Auth.Tests.Api.UseCases.RegisterUser;

public sealed class RegisterUserEndpointTests
{
    [Fact]
    public async Task Invalid_registration_returns_problem_without_persisting()
    {
        using var factory = new AuthFactory();
        var response = await factory.CreateClient().PostAsJsonAsync("/api/auth/register", new { email = "bad", password = "short" });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var connection = new SqliteConnection($"Data Source={factory.DatabasePath}");
        await connection.OpenAsync();
        var command = connection.CreateCommand();
        command.CommandText = "SELECT COUNT(*) FROM Users";
        Assert.Equal(0L, (long)(await command.ExecuteScalarAsync())!);
    }
}
