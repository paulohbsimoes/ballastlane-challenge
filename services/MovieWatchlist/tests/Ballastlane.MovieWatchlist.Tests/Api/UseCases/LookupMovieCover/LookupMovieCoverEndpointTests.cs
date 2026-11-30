using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Ballastlane.MovieWatchlist.Tests.TestSupport;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Tests.Api.UseCases.LookupMovieCover;

public sealed class LookupMovieCoverEndpointTests
{
    private static HttpResponseMessage JsonResponse(string json, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task Returns_cover_metadata_for_matching_title_and_year_and_null_fields_when_not_found()
    {
        var handler = new StubHttpMessageHandler((req, _) =>
        {
            if (req.RequestUri!.Query.Contains("t=Arrival"))
            {
                return Task.FromResult(JsonResponse("""
                    {
                      "Response": "True",
                      "Title": "Arrival",
                      "Year": "2016",
                      "Director": "Denis Villeneuve",
                      "Poster": "https://example.com/arrival.jpg"
                    }
                    """));
            }
            return Task.FromResult(JsonResponse("""{"Response":"False","Error":"Movie not found!"}"""));
        });

        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "key" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var foundResponse = await client.GetAsync("/api/movies/cover?title=Arrival&year=2016");
        Assert.Equal(HttpStatusCode.OK, foundResponse.StatusCode);
        var found = await foundResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("https://example.com/arrival.jpg", found.GetProperty("posterUrl").GetString());
        Assert.Equal(2016, found.GetProperty("year").GetInt32());
        Assert.Equal("Denis Villeneuve", found.GetProperty("director").GetString());

        var missingResponse = await client.GetAsync("/api/movies/cover?title=UnknownFilm");
        Assert.Equal(HttpStatusCode.OK, missingResponse.StatusCode);
        var missing = await missingResponse.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, missing.GetProperty("posterUrl").ValueKind);
        Assert.Equal(JsonValueKind.Null, missing.GetProperty("year").ValueKind);
        Assert.Equal(JsonValueKind.Null, missing.GetProperty("director").ValueKind);
    }

    [Fact]
    public async Task Missing_api_key_returns_503_and_invalid_year_returns_400()
    {
        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "" });
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await client.GetAsync("/api/movies/cover?title=Arrival")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/movies/cover?title=Arrival&year=1800")).StatusCode);
    }

    [Fact]
    public async Task Unauthenticated_request_returns_401()
    {
        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "key" });
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/movies/cover?title=Arrival")).StatusCode);
    }

    [Fact]
    public async Task Upstream_timeout_returns_504_and_invalid_upstream_response_returns_502()
    {
        var handler = new StubHttpMessageHandler((req, _) =>
        {
            if (req.RequestUri!.Query.Contains("t=SlowMovie"))
                throw new TaskCanceledException("Simulated upstream timeout");
            return Task.FromResult(JsonResponse("server error", HttpStatusCode.InternalServerError));
        });

        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "key" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        Assert.Equal(HttpStatusCode.BadGateway, (await client.GetAsync("/api/movies/cover?title=BrokenMovie")).StatusCode);
        Assert.Equal(HttpStatusCode.GatewayTimeout, (await client.GetAsync("/api/movies/cover?title=SlowMovie")).StatusCode);
    }
}
