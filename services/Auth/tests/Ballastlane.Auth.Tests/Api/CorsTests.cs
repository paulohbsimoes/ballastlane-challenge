using System.Net;
using System.Net.Http.Json;
using Ballastlane.Auth.Tests.TestSupport;

namespace Ballastlane.Auth.Tests.Api;

public sealed class CorsTests
{
    [Fact]
    public async Task Unconfigured_cors_does_not_emit_allow_origin_header()
    {
        using var auth = new AuthFactory();
        var client = auth.CreateClient();

        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register")
        {
            Content = JsonContent.Create(new { email = "cors-off@example.com", password = "correct horse battery" })
        };
        request.Headers.Add("Origin", "https://app.example.com");

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Fact]
    public async Task Configured_cors_allows_preflight_and_real_requests_for_allowed_origin()
    {
        using var auth = new AuthFactory(new Dictionary<string, string?>
        {
            ["Cors:AllowedOrigins:0"] = "https://app.example.com"
        });
        var client = auth.CreateClient();

        using var preflight = new HttpRequestMessage(HttpMethod.Options, "/api/auth/me");
        preflight.Headers.Add("Origin", "https://app.example.com");
        preflight.Headers.Add("Access-Control-Request-Method", "GET");
        preflight.Headers.Add("Access-Control-Request-Headers", "Authorization, Content-Type");

        var preflightResponse = await client.SendAsync(preflight);

        Assert.Equal(HttpStatusCode.NoContent, preflightResponse.StatusCode);
        Assert.Equal("https://app.example.com", Assert.Single(preflightResponse.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.False(preflightResponse.Headers.Contains("Access-Control-Allow-Credentials"));

        using var register = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register")
        {
            Content = JsonContent.Create(new { email = "cors-on@example.com", password = "correct horse battery" })
        };
        register.Headers.Add("Origin", "https://app.example.com");

        var registerResponse = await client.SendAsync(register);

        Assert.Equal(HttpStatusCode.Created, registerResponse.StatusCode);
        Assert.Equal("https://app.example.com", Assert.Single(registerResponse.Headers.GetValues("Access-Control-Allow-Origin")));
    }

    [Fact]
    public async Task Configured_cors_does_not_allow_unlisted_origin()
    {
        using var auth = new AuthFactory(new Dictionary<string, string?>
        {
            ["Cors:AllowedOrigins:0"] = "https://app.example.com"
        });
        var client = auth.CreateClient();

        using var preflight = new HttpRequestMessage(HttpMethod.Options, "/api/auth/login");
        preflight.Headers.Add("Origin", "https://evil.example.com");
        preflight.Headers.Add("Access-Control-Request-Method", "POST");

        var response = await client.SendAsync(preflight);

        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Theory]
    [InlineData("*")]
    [InlineData("https://app.example.com/path")]
    [InlineData("https://app.example.com?query=1")]
    [InlineData("ftp://app.example.com")]
    [InlineData("not-a-uri")]
    public void Invalid_cors_origin_fails_startup(string invalidOrigin)
    {
        using var auth = new AuthFactory(new Dictionary<string, string?>
        {
            ["Cors:AllowedOrigins:0"] = invalidOrigin
        });

        Assert.Throws<InvalidOperationException>(() => auth.CreateClient());
    }
}
