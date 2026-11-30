using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Ballastlane.MovieWatchlist.Tests.TestSupport;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Tests.Api;

public sealed class ProgramTests
{
    private static HttpResponseMessage JsonResponse(string json, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    private static IEnumerable<string> ComparableProblemFields(JsonElement problem) =>
        problem.EnumerateObject()
            .Where(p => p.Name != "traceId")
            .OrderBy(p => p.Name)
            .Select(p => $"{p.Name}={p.Value.GetRawText()}");

    [Fact]
    public async Task Valid_token_succeeds_without_provider_configuration()
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/test/protected")).StatusCode);
    }

    [Theory]
    [InlineData("missing")]
    [InlineData("malformed")]
    [InlineData("expired")]
    [InlineData("future")]
    [InlineData("wrong-key")]
    [InlineData("wrong-algorithm")]
    [InlineData("wrong-issuer")]
    [InlineData("wrong-audience")]
    [InlineData("missing-expiration")]
    [InlineData("missing-sub")]
    [InlineData("duplicate-sub")]
    [InlineData("invalid-sub")]
    [InlineData("empty-sub")]
    public async Task Invalid_tokens_are_rejected(string variant)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        if (variant != "missing") client.DefaultRequestHeaders.Authorization = new("Bearer", variant == "malformed" ? "invalid" : TestTokens.Create(variant));
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/test/protected")).StatusCode);
    }

    [Theory]
    [InlineData("Auth:Jwt:Issuer", "")]
    [InlineData("Auth:Jwt:Audience", " ")]
    [InlineData("Auth:Jwt:SigningKeyBase64", "private-invalid-secret")]
    [InlineData("Auth:Jwt:SigningKeyBase64", "YQ==")]
    [InlineData("ConnectionStrings:AppDb", "")]
    public void Invalid_configuration_fails_without_secret_output(string name, string value)
    {
        using var factory = new WatchlistFactory(new() { [name] = value });
        var error = Assert.ThrowsAny<Exception>(() => factory.CreateClient());
        Assert.DoesNotContain("private-invalid-secret", error.ToString());
    }

    [Theory]
    [InlineData("/test/failure", 500)]
    [InlineData("/test/json", 400)]
    public async Task Errors_use_safe_problem_details(string route, int status)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());
        var response = route.EndsWith("json")
            ? await client.PostAsync(route, new StringContent("{broken", Encoding.UTF8, "application/json"))
            : await client.GetAsync(route);
        Assert.Equal(status, (int)response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("private-exception-sentinel", body);
        using var json = JsonDocument.Parse(body);
        Assert.Equal(status, json.RootElement.GetProperty("status").GetInt32());
        Assert.True(json.RootElement.TryGetProperty("type", out _));
        Assert.True(json.RootElement.TryGetProperty("title", out _));
    }

    [Fact]
    public async Task Search_add_list_update_delete_flow_enforces_two_user_isolation_throughout()
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse("""
            {
              "Response": "True",
              "totalResults": "1",
              "Search": [
                { "Title": "Inception", "Year": "2010", "imdbID": "tt1375666", "Type": "movie", "Poster": "N/A" }
              ]
            }
            """)));

        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "controlled-test-key" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));

        var userA = Guid.NewGuid();
        var userB = Guid.NewGuid();
        using var clientA = app.CreateClient();
        clientA.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: userA));
        using var clientB = app.CreateClient();
        clientB.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: userB));

        var searchResponse = await clientA.GetAsync("/api/movies/search?title=Inception");
        Assert.Equal(HttpStatusCode.OK, searchResponse.StatusCode);
        var searchJson = await searchResponse.Content.ReadFromJsonAsync<JsonElement>();
        var firstHit = Assert.Single(searchJson.GetProperty("items").EnumerateArray());
        var hitTitle = firstHit.GetProperty("title").GetString()!;
        var hitImdbId = firstHit.GetProperty("imdbId").GetString()!;
        Assert.Equal("Inception", hitTitle);
        Assert.Equal("tt1375666", hitImdbId);

        var addA = await clientA.PostAsJsonAsync("/api/watchlist", new { title = hitTitle, imdbId = hitImdbId });
        Assert.Equal(HttpStatusCode.Created, addA.StatusCode);
        var entryA = await addA.Content.ReadFromJsonAsync<JsonElement>();
        var entryAId = entryA.GetProperty("id").GetGuid();
        Assert.Equal("planned", entryA.GetProperty("status").GetString());
        Assert.Equal("tt1375666", entryA.GetProperty("imdbId").GetString());

        var listA1 = (await (await clientA.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToArray();
        Assert.Single(listA1);
        var listB1 = (await (await clientB.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToArray();
        Assert.Empty(listB1);

        var addB = await clientB.PostAsJsonAsync("/api/watchlist", new { title = hitTitle, imdbId = hitImdbId });
        Assert.Equal(HttpStatusCode.Created, addB.StatusCode);
        var entryBId = (await addB.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        Assert.NotEqual(entryAId, entryBId);

        var unauthorizedUpdate = await clientB.PutAsJsonAsync($"/api/watchlist/{entryAId}", new { title = "Stolen", status = "watched" });
        var unknownUpdate = await clientB.PutAsJsonAsync($"/api/watchlist/{Guid.NewGuid()}", new { title = "Stolen", status = "watched" });
        Assert.Equal(HttpStatusCode.NotFound, unauthorizedUpdate.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknownUpdate.StatusCode);
        Assert.Equal(
            ComparableProblemFields(await unknownUpdate.Content.ReadFromJsonAsync<JsonElement>()),
            ComparableProblemFields(await unauthorizedUpdate.Content.ReadFromJsonAsync<JsonElement>()));

        var unauthorizedDelete = await clientB.DeleteAsync($"/api/watchlist/{entryAId}");
        var unknownDelete = await clientB.DeleteAsync($"/api/watchlist/{Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.NotFound, unauthorizedDelete.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknownDelete.StatusCode);
        Assert.Equal(
            ComparableProblemFields(await unknownDelete.Content.ReadFromJsonAsync<JsonElement>()),
            ComparableProblemFields(await unauthorizedDelete.Content.ReadFromJsonAsync<JsonElement>()));

        var victimCheck = Assert.Single((await (await clientA.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal("Inception", victimCheck.GetProperty("title").GetString());
        Assert.Equal("planned", victimCheck.GetProperty("status").GetString());

        var updateA = await clientA.PutAsJsonAsync($"/api/watchlist/{entryAId}", new { title = "Inception (IMAX)", status = "watched" });
        Assert.Equal(HttpStatusCode.OK, updateA.StatusCode);
        var updatedA = await updateA.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Inception (IMAX)", updatedA.GetProperty("title").GetString());
        Assert.Equal("watched", updatedA.GetProperty("status").GetString());
        Assert.Equal("tt1375666", updatedA.GetProperty("imdbId").GetString());

        var listedUpdatedA = Assert.Single((await (await clientA.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal("watched", listedUpdatedA.GetProperty("status").GetString());

        var deleteA = await clientA.DeleteAsync($"/api/watchlist/{entryAId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteA.StatusCode);
        Assert.Empty(await deleteA.Content.ReadAsByteArrayAsync());

        Assert.Empty((await (await clientA.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        var remainingB = Assert.Single((await (await clientB.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal(entryBId, remainingB.GetProperty("id").GetGuid());
        Assert.Equal("Inception", remainingB.GetProperty("title").GetString());
        Assert.Equal("planned", remainingB.GetProperty("status").GetString());
    }

    [Fact]
    public async Task Manual_flow_works_completely_offline_without_omdb_and_isolates_users()
    {
        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "" });
        using var offline = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler<RejectOutboundHandler>())
                .AddTransient<RejectOutboundHandler>()));

        var userA = Guid.NewGuid();
        var userB = Guid.NewGuid();
        using var clientA = offline.CreateClient();
        clientA.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: userA));
        using var clientB = offline.CreateClient();
        clientB.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: userB));

        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await clientA.GetAsync("/api/movies/search?title=Dune")).StatusCode);

        var first = await clientA.PostAsJsonAsync("/api/watchlist", new { title = "  Home Video  " });
        var second = await clientA.PostAsJsonAsync("/api/watchlist", new { title = "Home Video" });
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Created, second.StatusCode);
        var firstId = (await first.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var secondId = (await second.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        Assert.Empty((await (await clientB.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, (await clientB.PutAsJsonAsync($"/api/watchlist/{firstId}", new { title = "X", status = "watched" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await clientB.DeleteAsync($"/api/watchlist/{firstId}")).StatusCode);

        var updated = await clientA.PutAsJsonAsync($"/api/watchlist/{firstId}", new { title = "Home Video (Edited)", status = "watched" });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);
        Assert.Null((await updated.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("imdbId").GetString());

        Assert.Equal(HttpStatusCode.NoContent, (await clientA.DeleteAsync($"/api/watchlist/{secondId}")).StatusCode);

        var finalList = (await (await clientA.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToArray();
        var kept = Assert.Single(finalList);
        Assert.Equal(firstId, kept.GetProperty("id").GetGuid());
        Assert.Equal("Home Video (Edited)", kept.GetProperty("title").GetString());
        Assert.Equal("watched", kept.GetProperty("status").GetString());
    }

    [Fact]
    public async Task Swagger_is_exposed_in_development_with_all_routes_and_bearer_security_but_disabled_in_production()
    {
        using var prodFactory = new WatchlistFactory();
        using var prodClient = prodFactory.CreateClient();
        Assert.NotEqual(HttpStatusCode.OK, (await prodClient.GetAsync("/swagger/v1/swagger.json")).StatusCode);

        using var devFactory = prodFactory.WithWebHostBuilder(builder => builder.UseEnvironment("Development"));
        using var devClient = devFactory.CreateClient();
        var response = await devClient.GetAsync("/swagger/v1/swagger.json");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var doc = await response.Content.ReadFromJsonAsync<JsonElement>();
        var paths = doc.GetProperty("paths");
        Assert.True(paths.TryGetProperty("/api/movies/search", out var searchPath) && searchPath.TryGetProperty("get", out _));
        Assert.True(paths.TryGetProperty("/api/watchlist", out var watchlistPath) &&
            watchlistPath.TryGetProperty("get", out _) && watchlistPath.TryGetProperty("post", out _));
        Assert.True(paths.TryGetProperty("/api/watchlist/{id}", out var itemPath) &&
            itemPath.TryGetProperty("put", out _) && itemPath.TryGetProperty("delete", out _));

        var bearerScheme = doc.GetProperty("components").GetProperty("securitySchemes").GetProperty("Bearer");
        Assert.Equal("http", bearerScheme.GetProperty("type").GetString());
        Assert.Equal("bearer", bearerScheme.GetProperty("scheme").GetString());
    }
}
