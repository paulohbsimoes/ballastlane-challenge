using System.Net;
using System.Net.Http.Headers;
using Ballastlane.MovieWatchlist.Tests.TestSupport;

namespace Ballastlane.MovieWatchlist.Tests.Api;

public sealed class CorsTests
{
    [Fact]
    public async Task Unconfigured_cors_does_not_emit_allow_origin_header()
    {
        using var factory = new WatchlistFactory();
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.Create(ownerId: Guid.NewGuid()));

        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/watchlist");
        request.Headers.Add("Origin", "https://app.example.com");

        var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Theory]
    [InlineData("GET", "/api/watchlist")]
    [InlineData("POST", "/api/watchlist")]
    [InlineData("PUT", "/api/watchlist/00000000-0000-0000-0000-000000000001")]
    [InlineData("DELETE", "/api/watchlist/00000000-0000-0000-0000-000000000001")]
    [InlineData("GET", "/api/movies/search?title=matrix")]
    public async Task Configured_cors_allows_preflight_without_bearer_token(string method, string path)
    {
        using var factory = new WatchlistFactory(new Dictionary<string, string?>
        {
            ["Cors:AllowedOrigins:0"] = "https://app.example.com"
        });
        var client = factory.CreateClient();

        using var preflight = new HttpRequestMessage(HttpMethod.Options, path);
        preflight.Headers.Add("Origin", "https://app.example.com");
        preflight.Headers.Add("Access-Control-Request-Method", method);
        preflight.Headers.Add("Access-Control-Request-Headers", "Authorization, Content-Type");

        var response = await client.SendAsync(preflight);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal("https://app.example.com", Assert.Single(response.Headers.GetValues("Access-Control-Allow-Origin")));
        Assert.False(response.Headers.Contains("Access-Control-Allow-Credentials"));
    }

    [Fact]
    public async Task Configured_cors_emits_allow_origin_on_authenticated_request_and_rejects_unlisted_origin()
    {
        using var factory = new WatchlistFactory(new Dictionary<string, string?>
        {
            ["Cors:AllowedOrigins:0"] = "https://app.example.com"
        });
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", TestTokens.Create(ownerId: Guid.NewGuid()));

        using var allowed = new HttpRequestMessage(HttpMethod.Get, "/api/watchlist");
        allowed.Headers.Add("Origin", "https://app.example.com");
        var allowedResponse = await client.SendAsync(allowed);
        Assert.Equal(HttpStatusCode.OK, allowedResponse.StatusCode);
        Assert.Equal("https://app.example.com", Assert.Single(allowedResponse.Headers.GetValues("Access-Control-Allow-Origin")));

        using var unlisted = new HttpRequestMessage(HttpMethod.Get, "/api/watchlist");
        unlisted.Headers.Add("Origin", "https://evil.example.com");
        var unlistedResponse = await client.SendAsync(unlisted);
        Assert.Equal(HttpStatusCode.OK, unlistedResponse.StatusCode);
        Assert.False(unlistedResponse.Headers.Contains("Access-Control-Allow-Origin"));
    }

    [Theory]
    [InlineData("*")]
    [InlineData("https://app.example.com/path")]
    [InlineData("https://app.example.com?query=1")]
    [InlineData("ftp://app.example.com")]
    [InlineData("not-a-uri")]
    public void Invalid_cors_origin_fails_startup(string invalidOrigin)
    {
        using var factory = new WatchlistFactory(new Dictionary<string, string?>
        {
            ["Cors:AllowedOrigins:0"] = invalidOrigin
        });

        Assert.Throws<InvalidOperationException>(() => factory.CreateClient());
    }
}
