using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Tests.TestSupport;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Tests.Api.UseCases.UpdateWatchlistEntry;

public sealed class UpdateWatchlistEntryEndpointTests
{
    [Fact]
    public async Task Updates_title_and_status_through_all_transitions_offline_preserving_immutable_fields()
    {
        using var factory = new WatchlistFactory();
        using var offline = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler<RejectOutboundHandler>())
                .AddTransient<RejectOutboundHandler>()));
        using var client = offline.CreateClient();
        var owner = Guid.NewGuid();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));

        var created = await (await client.PostAsJsonAsync("/api/watchlist", new { title = "Initial Title", imdbId = "tt1234567" }))
            .Content.ReadFromJsonAsync<JsonElement>();
        var id = created.GetProperty("id").GetGuid();

        DateTimeOffset originalCreatedAt;
        using (var scope = offline.Services.CreateScope())
            originalCreatedAt = Assert.Single(await scope.ServiceProvider.GetRequiredService<IWatchlistRepository>().ListAsync(owner, default)).CreatedAt;

        var transitions = new[]
        {
            ("  Same  State  ", "Same  State", "planned"),
            ("  Now Watched ", "Now Watched", "watched"),
            ("Still  Watched", "Still  Watched", "watched"),
            ("Back to Planned", "Back to Planned", "planned")
        };

        foreach (var (rawTitle, expectedTitle, status) in transitions)
        {
            var response = await client.PutAsJsonAsync($"/api/watchlist/{id}", new
            {
                title = rawTitle,
                status,
                id = Guid.NewGuid(),
                ownerId = Guid.NewGuid(),
                imdbId = "tt9999999",
                createdAt = "2000-01-01T00:00:00Z"
            });
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var updated = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(new[] { "director", "id", "imdbId", "posterUrl", "status", "title", "year" }, updated.EnumerateObject().Select(p => p.Name).Order());
            Assert.Equal(id, updated.GetProperty("id").GetGuid());
            Assert.Equal(expectedTitle, updated.GetProperty("title").GetString());
            Assert.Equal(status, updated.GetProperty("status").GetString());
            Assert.Equal("tt1234567", updated.GetProperty("imdbId").GetString());
        }

        var list = (await (await client.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToArray();
        var listed = Assert.Single(list);
        Assert.Equal(id, listed.GetProperty("id").GetGuid());
        Assert.Equal("Back to Planned", listed.GetProperty("title").GetString());
        Assert.Equal("planned", listed.GetProperty("status").GetString());
        Assert.Equal("tt1234567", listed.GetProperty("imdbId").GetString());

        using (var scope = offline.Services.CreateScope())
        {
            var stored = Assert.Single(await scope.ServiceProvider.GetRequiredService<IWatchlistRepository>().ListAsync(owner, default));
            Assert.Equal(owner, stored.OwnerId);
            Assert.Equal(originalCreatedAt, stored.CreatedAt);
            Assert.Equal("tt1234567", stored.ImdbId);
        }
    }

    [Theory]
    [InlineData("{}", "title", "status")]
    [InlineData("{\"title\":\"Only Title\"}", "status", null)]
    [InlineData("{\"status\":\"watched\"}", "title", null)]
    [InlineData("{\"title\":\"   \",\"status\":\"watched\"}", "title", null)]
    [InlineData("{\"title\":\"Movie\",\"status\":\"Watched\"}", "status", null)]
    [InlineData("{\"title\":\"Movie\",\"status\":\"invalid\"}", "status", null)]
    public async Task Invalid_payload_returns_validation_problem_without_modifying_entry(string body, string field1, string? field2)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        var owner = Guid.NewGuid();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));

        var created = await (await client.PostAsJsonAsync("/api/watchlist", new { title = "Original", imdbId = "tt1234567" }))
            .Content.ReadFromJsonAsync<JsonElement>();
        var id = created.GetProperty("id").GetGuid();

        var response = await client.PutAsync($"/api/watchlist/{id}", new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(400, problem.GetProperty("status").GetInt32());
        Assert.True(problem.GetProperty("errors").TryGetProperty(field1, out _));
        if (field2 is not null) Assert.True(problem.GetProperty("errors").TryGetProperty(field2, out _));

        var listed = Assert.Single((await (await client.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal("Original", listed.GetProperty("title").GetString());
        Assert.Equal("planned", listed.GetProperty("status").GetString());
    }

    [Theory]
    [InlineData("null")]
    [InlineData("{broken")]
    public async Task Malformed_json_returns_bad_request_problem_without_modifying_entry(string body)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        var owner = Guid.NewGuid();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));
        var id = (await (await client.PostAsJsonAsync("/api/watchlist", new { title = "Original" })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var response = await client.PutAsync($"/api/watchlist/{id}", new StringContent(body, Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var listed = Assert.Single((await (await client.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal("Original", listed.GetProperty("title").GetString());
    }

    [Theory]
    [InlineData("not-a-uuid")]
    [InlineData("00000000-0000-0000-0000-000000000000")]
    public async Task Invalid_route_uuid_returns_bad_request_problem(string routeId)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.PutAsJsonAsync($"/api/watchlist/{routeId}", new { title = "Updated", status = "watched" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(400, problem.GetProperty("status").GetInt32());
        Assert.True(problem.GetProperty("errors").TryGetProperty("id", out _));
    }

    [Fact]
    public async Task Unknown_and_other_owner_entries_return_identical_404_and_leave_victim_unchanged()
    {
        using var factory = new WatchlistFactory();
        var ownerA = Guid.NewGuid();
        var ownerB = Guid.NewGuid();

        using var clientA = factory.CreateClient();
        clientA.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: ownerA));
        var victimId = (await (await clientA.PostAsJsonAsync("/api/watchlist", new { title = "Victim Movie", imdbId = "tt1234567" }))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        using var clientB = factory.CreateClient();
        clientB.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: ownerB));
        var otherOwnerResponse = await clientB.PutAsJsonAsync($"/api/watchlist/{victimId}", new { title = "Hijacked", status = "watched" });
        var unknownResponse = await clientB.PutAsJsonAsync($"/api/watchlist/{Guid.NewGuid()}", new { title = "Hijacked", status = "watched" });

        Assert.Equal(HttpStatusCode.NotFound, otherOwnerResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknownResponse.StatusCode);
        Assert.Equal("application/problem+json", otherOwnerResponse.Content.Headers.ContentType?.MediaType);
        Assert.Equal("application/problem+json", unknownResponse.Content.Headers.ContentType?.MediaType);

        var otherProblem = JsonDocument.Parse(await otherOwnerResponse.Content.ReadAsStringAsync()).RootElement;
        var unknownProblem = JsonDocument.Parse(await unknownResponse.Content.ReadAsStringAsync()).RootElement;
        Assert.Equal(
            unknownProblem.EnumerateObject().Where(p => p.Name != "traceId").OrderBy(p => p.Name).Select(p => $"{p.Name}={p.Value.GetRawText()}"),
            otherProblem.EnumerateObject().Where(p => p.Name != "traceId").OrderBy(p => p.Name).Select(p => $"{p.Name}={p.Value.GetRawText()}"));

        Assert.Equal(404, otherProblem.GetProperty("status").GetInt32());
        Assert.True(otherProblem.TryGetProperty("type", out _));
        Assert.True(otherProblem.TryGetProperty("title", out _));

        var victimEntry = Assert.Single((await (await clientA.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal("Victim Movie", victimEntry.GetProperty("title").GetString());
        Assert.Equal("planned", victimEntry.GetProperty("status").GetString());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Missing_or_invalid_token_cannot_update_and_leaves_data_unchanged(bool invalid)
    {
        using var factory = new WatchlistFactory();
        var owner = Guid.NewGuid();
        using var authed = factory.CreateClient();
        authed.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));
        var id = (await (await authed.PostAsJsonAsync("/api/watchlist", new { title = "Protected" })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        using var unauthed = factory.CreateClient();
        if (invalid) unauthed.DefaultRequestHeaders.Authorization = new("Bearer", "invalid");
        var response = await unauthed.PutAsJsonAsync($"/api/watchlist/{id}", new { title = "Changed", status = "watched" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        var entry = Assert.Single((await (await authed.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal("Protected", entry.GetProperty("title").GetString());
        Assert.Equal("planned", entry.GetProperty("status").GetString());
    }

    [Fact]
    public async Task Concurrent_updates_use_last_successful_write_wins_without_tearing()
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());
        var id = (await (await client.PostAsJsonAsync("/api/watchlist", new { title = "Initial" })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var responses = await Task.WhenAll(
            Task.Run(() => client.PutAsJsonAsync($"/api/watchlist/{id}", new { title = "First Update", status = "watched" })),
            Task.Run(() => client.PutAsJsonAsync($"/api/watchlist/{id}", new { title = "Second Update", status = "planned" })));

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        var stored = Assert.Single((await (await client.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        var pair = (stored.GetProperty("title").GetString(), stored.GetProperty("status").GetString());
        Assert.Contains(pair, new (string?, string?)[] { ("First Update", "watched"), ("Second Update", "planned") });
    }
}
