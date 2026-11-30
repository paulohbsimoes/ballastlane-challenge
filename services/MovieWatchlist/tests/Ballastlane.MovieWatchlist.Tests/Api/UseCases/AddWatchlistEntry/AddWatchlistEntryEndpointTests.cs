using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Tests.TestSupport;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Tests.Api.UseCases.AddWatchlistEntry;

public sealed class AddWatchlistEntryEndpointTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("tt1234567")]
    public async Task Adds_normalized_planned_entries_offline_with_only_public_fields(string? imdbId)
    {
        using var factory = new WatchlistFactory();
        using var offline = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(client => client.ConfigurePrimaryHttpMessageHandler<RejectOutboundHandler>())
                .AddTransient<RejectOutboundHandler>()));
        using var client = offline.CreateClient();
        var owner = Guid.NewGuid();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));
        var submittedId = Guid.NewGuid();
        var response = await client.PostAsJsonAsync("/api/watchlist", new { title = "  The  Movie  ", imdbId, id = submittedId, ownerId = Guid.NewGuid(), status = "watched", createdAt = "2000-01-01" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Null(response.Headers.Location);
        var entry = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(new[] { "director", "id", "imdbId", "posterUrl", "status", "title", "year" }, entry.EnumerateObject().Select(p => p.Name).Order());
        var id = entry.GetProperty("id").GetGuid();
        Assert.NotEqual(Guid.Empty, id);
        Assert.NotEqual(submittedId, id);
        Assert.Equal("The  Movie", entry.GetProperty("title").GetString());
        Assert.Equal("planned", entry.GetProperty("status").GetString());
        Assert.Equal(imdbId, entry.GetProperty("imdbId").GetString());
        using var scope = offline.Services.CreateScope();
        var stored = Assert.Single(await scope.ServiceProvider.GetRequiredService<IWatchlistRepository>().ListAsync(owner, default));
        Assert.Equal(id, stored.Id);
        Assert.InRange(stored.CreatedAt, DateTimeOffset.UtcNow.AddMinutes(-1), DateTimeOffset.UtcNow);
    }

    [Theory]
    [InlineData("{}", "title")]
    [InlineData("{\"title\":\"  \"}", "title")]
    [InlineData("{\"title\":\"Movie\",\"imdbId\":\"\"}", "imdbId")]
    public async Task Invalid_input_has_field_errors_and_does_not_write(string body, string field)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        var owner = Guid.NewGuid();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));
        var response = await client.PostAsync("/api/watchlist", new StringContent(body, System.Text.Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(problem.GetProperty("errors").TryGetProperty(field, out _));
        using var scope = factory.Services.CreateScope();
        Assert.Empty(await scope.ServiceProvider.GetRequiredService<IWatchlistRepository>().ListAsync(owner, default));
    }

    [Theory]
    [InlineData("null")]
    [InlineData("{broken")]
    public async Task Invalid_json_body_returns_problem_without_writing(string body)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        var owner = Guid.NewGuid();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));
        var response = await client.PostAsync("/api/watchlist", new StringContent(body, System.Text.Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var scope = factory.Services.CreateScope();
        Assert.Empty(await scope.ServiceProvider.GetRequiredService<IWatchlistRepository>().ListAsync(owner, default));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Missing_or_invalid_token_cannot_add(bool invalid)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        if (invalid) client.DefaultRequestHeaders.Authorization = new("Bearer", "invalid");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/watchlist", new { title = "Movie" })).StatusCode);
    }

    [Fact]
    public async Task Enriches_director_via_omdb_when_configured_and_preserves_search_metadata()
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent("""
                {
                  "Response": "True",
                  "Title": "The Matrix",
                  "Year": "1999",
                  "Director": "Lana Wachowski, Lilly Wachowski",
                  "Poster": "https://example.com/matrix-detail.jpg"
                }
                """, System.Text.Encoding.UTF8, "application/json")
        }));

        using var factory = new WatchlistFactory(new() { ["Omdb:ApiKey"] = "test-key" });
        using var app = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => handler))));
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.PostAsJsonAsync("/api/watchlist", new
        {
            title = "The Matrix",
            imdbId = "tt0133093",
            year = 1999,
            posterUrl = "https://example.com/matrix-search.jpg"
        });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var entry = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(1999, entry.GetProperty("year").GetInt32());
        Assert.Equal("Lana Wachowski, Lilly Wachowski", entry.GetProperty("director").GetString());
        Assert.Equal("https://example.com/matrix-search.jpg", entry.GetProperty("posterUrl").GetString());
        Assert.Single(handler.Requests);
    }

    [Fact]
    public async Task Concurrent_duplicates_have_one_created_and_one_conflict_but_manual_titles_repeat()
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());
        var responses = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => Task.Run(() => client.PostAsJsonAsync("/api/watchlist", new { title = "Movie", imdbId = "tt1234567" }))));
        Assert.Equal(new[] { HttpStatusCode.Created, HttpStatusCode.Conflict }, responses.Select(r => r.StatusCode).Order());
        Assert.Equal("application/problem+json", responses.Single(r => r.StatusCode == HttpStatusCode.Conflict).Content.Headers.ContentType?.MediaType);
        for (var i = 0; i < 2; i++)
            Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/watchlist", new { title = "Movie" })).StatusCode);
    }
}
