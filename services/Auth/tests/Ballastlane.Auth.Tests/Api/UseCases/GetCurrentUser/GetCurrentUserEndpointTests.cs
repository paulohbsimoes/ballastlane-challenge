using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Ballastlane.Auth.Tests.TestSupport;
using Microsoft.Data.Sqlite;

namespace Ballastlane.Auth.Tests.Api.UseCases.GetCurrentUser;

public sealed class GetCurrentUserEndpointTests
{
    [Fact]
    public async Task Anonymous_request_is_rejected()
    {
        using var factory = new AuthFactory();

        var response = await factory.CreateClient().GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Returns_public_account_details_and_rejects_token_after_account_is_removed()
    {
        using var factory = new AuthFactory();
        var client = factory.CreateClient();
        var credentials = new { email = "person@example.com", password = "correct horse battery" };
        var registration = await client.PostAsJsonAsync("/api/auth/register", credentials);
        Assert.Equal(HttpStatusCode.Created, registration.StatusCode);
        using var registered = JsonDocument.Parse(await registration.Content.ReadAsStringAsync());
        var login = await client.PostAsJsonAsync("/api/auth/login", credentials);
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        using var token = JsonDocument.Parse(await login.Content.ReadAsStringAsync());
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token.RootElement.GetProperty("accessToken").GetString());

        var response = await client.GetAsync("/api/auth/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var account = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(new[] { "email", "id" }, account.RootElement.EnumerateObject().Select(property => property.Name).Order());
        Assert.Equal(registered.RootElement.GetProperty("id").GetString(), account.RootElement.GetProperty("id").GetString());
        Assert.Equal(credentials.email, account.RootElement.GetProperty("email").GetString());

        await using (var connection = new SqliteConnection($"Data Source={factory.DatabasePath};Pooling=False"))
        {
            await connection.OpenAsync();
            using var command = connection.CreateCommand();
            command.CommandText = "DELETE FROM Users";
            await command.ExecuteNonQueryAsync();
        }

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/auth/me")).StatusCode);
    }
}
