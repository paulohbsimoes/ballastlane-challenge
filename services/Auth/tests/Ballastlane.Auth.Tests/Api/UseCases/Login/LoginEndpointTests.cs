using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Ballastlane.Auth.Tests.TestSupport;

namespace Ballastlane.Auth.Tests.Api.UseCases.Login;

public sealed class LoginEndpointTests
{
    [Fact]
    public async Task Unknown_email_and_wrong_password_have_the_same_failure()
    {
        using var factory = new AuthFactory();
        var client = factory.CreateClient();
        await client.PostAsJsonAsync("/api/auth/register", new { email = "known@example.com", password = "correct horse battery" });
        var malformed = await client.PostAsJsonAsync("/api/auth/login", new { email = "bad", password = "" });
        Assert.Equal(HttpStatusCode.BadRequest, malformed.StatusCode);
        var unknown = await client.PostAsJsonAsync("/api/auth/login", new { email = "unknown@example.com", password = "correct horse battery" });
        var wrong = await client.PostAsJsonAsync("/api/auth/login", new { email = "known@example.com", password = "wrong password here" });
        Assert.Equal(HttpStatusCode.Unauthorized, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        using var unknownBody = JsonDocument.Parse(await unknown.Content.ReadAsStringAsync());
        using var wrongBody = JsonDocument.Parse(await wrong.Content.ReadAsStringAsync());
        Assert.Equal(unknownBody.RootElement.GetProperty("title").GetString(), wrongBody.RootElement.GetProperty("title").GetString());
        Assert.Equal(unknownBody.RootElement.GetProperty("detail").GetString(), wrongBody.RootElement.GetProperty("detail").GetString());
        Assert.Equal(unknownBody.RootElement.GetProperty("status").GetInt32(), wrongBody.RootElement.GetProperty("status").GetInt32());
    }
}
