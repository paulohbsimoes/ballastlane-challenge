using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Ballastlane.MovieWatchlist.Infrastructure.Movies;
using Ballastlane.MovieWatchlist.Tests.TestSupport;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Tests.Api.UseCases.SearchMovies;

public sealed class SearchMoviesEndpointTests
{
    private static HttpResponseMessage JsonResponse(string json, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task Trims_title_defaults_page_to_1_returns_exact_contract_and_does_not_modify_watchlist()
    {
        var handler = new StubHttpMessageHandler((req, _) =>
        {
            if (req.RequestUri!.Query.Contains("i=tt0133093"))
            {
                return Task.FromResult(JsonResponse("""
                    {
                      "Response": "True",
                      "Title": "The Matrix",
                      "Year": "1999",
                      "Director": "Lana Wachowski, Lilly Wachowski",
                      "Poster": "N/A"
                    }
                    """));
            }
            return Task.FromResult(JsonResponse("""
                {
                  "Response": "True",
                  "totalResults": "12",
                  "Search": [
                    { "Title": "The Matrix", "Year": "1999", "imdbID": "tt0133093", "Type": "movie", "Poster": "N/A" }
                  ]
                }
                """));
        });

        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "SENTINEL-KEY-123" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.GetAsync("/api/movies/search?title=%20%20The%20%20Matrix%20%20");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(new[] { "items", "page", "totalResults" }, body.EnumerateObject().Select(p => p.Name).Order());
        Assert.Equal(1, body.GetProperty("page").GetInt32());
        Assert.Equal(12, body.GetProperty("totalResults").GetInt32());

        var item = Assert.Single(body.GetProperty("items").EnumerateArray());
        Assert.Equal(new[] { "director", "imdbId", "posterUrl", "title", "year" }, item.EnumerateObject().Select(p => p.Name).Order());
        Assert.Equal("The Matrix", item.GetProperty("title").GetString());
        Assert.Equal("tt0133093", item.GetProperty("imdbId").GetString());
        Assert.Equal(1999, item.GetProperty("year").GetInt32());
        Assert.Equal("Lana Wachowski, Lilly Wachowski", item.GetProperty("director").GetString());
        Assert.Equal(JsonValueKind.Null, item.GetProperty("posterUrl").ValueKind);

        var searchRequest = Assert.Single(handler.Requests, r => r.RequestUri!.Query.Contains("s="));
        Assert.Contains("s=The%20%20Matrix", searchRequest.RequestUri!.Query);
        Assert.Contains("page=1", searchRequest.RequestUri.Query);

        var watchlist = await (await client.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Empty(watchlist.EnumerateArray());
    }

    [Fact]
    public async Task Explicit_not_found_returns_empty_results_with_requested_page_and_zero_total()
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse("""{"Response":"False","Error":"Movie not found!"}""")));

        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "key" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.GetAsync("/api/movies/search?title=Nonexistent&page=4");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Empty(body.GetProperty("items").EnumerateArray());
        Assert.Equal(4, body.GetProperty("page").GetInt32());
        Assert.Equal(0, body.GetProperty("totalResults").GetInt32());
    }

    [Theory]
    [InlineData("", "title")]
    [InlineData("?title=", "title")]
    [InlineData("?title=%20%20", "title")]
    [InlineData("?title=Matrix&page=", "page")]
    [InlineData("?title=Matrix&page=abc", "page")]
    [InlineData("?title=Matrix&page=0", "page")]
    [InlineData("?title=Matrix&page=-1", "page")]
    [InlineData("?title=Matrix&page=101", "page")]
    [InlineData("?title=Matrix&page=1.5", "page")]
    public async Task Invalid_query_returns_400_validation_problem_and_never_calls_provider(string query, string field)
    {
        var handler = new StubHttpMessageHandler((_, _) => throw new InvalidOperationException("Provider must not be called."));
        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "key" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.GetAsync($"/api/movies/search{query}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(400, problem.GetProperty("status").GetInt32());
        Assert.True(problem.GetProperty("errors").TryGetProperty(field, out _));
        Assert.Empty(handler.Requests);
    }

    [Fact]
    public async Task Overlong_title_returns_400_validation_problem_without_calling_provider()
    {
        var handler = new StubHttpMessageHandler((_, _) => throw new InvalidOperationException("Provider must not be called."));
        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "key" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.GetAsync($"/api/movies/search?title={new string('a', 201)}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errors").TryGetProperty("title", out _));
        Assert.Empty(handler.Requests);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Missing_or_invalid_token_returns_401_without_calling_provider(bool invalid)
    {
        var handler = new StubHttpMessageHandler((_, _) => throw new InvalidOperationException("Provider must not be called."));
        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "key" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));
        using var client = app.CreateClient();
        if (invalid) client.DefaultRequestHeaders.Authorization = new("Bearer", "invalid");

        var response = await client.GetAsync("/api/movies/search?title=Matrix");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Empty(handler.Requests);
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError, "RAW_PROVIDER_500_SECRET", HttpStatusCode.BadGateway)]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"RAW_PROVIDER_UNKNOWN_ERROR"}""", HttpStatusCode.BadGateway)]
    [InlineData(HttpStatusCode.TooManyRequests, "RAW_RATE_LIMIT_BODY", HttpStatusCode.ServiceUnavailable)]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"Invalid API key! RAW_SECRET_DETAIL"}""", HttpStatusCode.ServiceUnavailable)]
    public async Task Provider_failures_map_to_problem_details_without_leaking_raw_errors_or_secrets(
        HttpStatusCode upstreamStatus,
        string upstreamBody,
        HttpStatusCode expectedStatus)
    {
        const string secretKey = "SENTINEL-OMDB-KEY-XYZ";
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse(upstreamBody, upstreamStatus)));

        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = secretKey });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.GetAsync("/api/movies/search?title=Matrix");

        Assert.Equal(expectedStatus, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var text = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain(secretKey, text);
        Assert.DoesNotContain("RAW_", text);
        var problem = JsonDocument.Parse(text).RootElement;
        Assert.Equal((int)expectedStatus, problem.GetProperty("status").GetInt32());
        Assert.True(problem.TryGetProperty("type", out _));
        Assert.True(problem.TryGetProperty("title", out _));
    }

    [Fact]
    public async Task Upstream_timeout_maps_to_504_problem_details()
    {
        var handler = new StubHttpMessageHandler(async (_, ct) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(30), ct);
            return JsonResponse("{}");
        });

        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "key" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.AddSingleton(new OmdbSettings("key", TimeSpan.FromMilliseconds(50)));
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler));
        }));
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.GetAsync("/api/movies/search?title=Matrix");

        Assert.Equal(HttpStatusCode.GatewayTimeout, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(504, problem.GetProperty("status").GetInt32());
    }

    [Fact]
    public async Task Missing_api_key_returns_503_for_search_while_watchlist_crud_still_works()
    {
        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "" });
        using var offline = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler<RejectOutboundHandler>())
                .AddTransient<RejectOutboundHandler>()));
        using var client = offline.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var searchResponse = await client.GetAsync("/api/movies/search?title=Matrix");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, searchResponse.StatusCode);
        Assert.Equal("application/problem+json", searchResponse.Content.Headers.ContentType?.MediaType);

        var addResponse = await client.PostAsJsonAsync("/api/watchlist", new { title = "Offline Movie" });
        Assert.Equal(HttpStatusCode.Created, addResponse.StatusCode);
        var id = (await addResponse.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/watchlist")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PutAsJsonAsync($"/api/watchlist/{id}", new { title = "Updated", status = "watched" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/watchlist/{id}")).StatusCode);
    }
}
