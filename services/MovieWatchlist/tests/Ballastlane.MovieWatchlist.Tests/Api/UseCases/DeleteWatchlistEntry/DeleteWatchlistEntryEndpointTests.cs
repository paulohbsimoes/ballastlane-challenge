using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Ballastlane.MovieWatchlist.Tests.TestSupport;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Tests.Api.UseCases.DeleteWatchlistEntry;

public sealed class DeleteWatchlistEntryEndpointTests
{
    [Fact]
    public async Task Deletes_own_entry_with_empty_204_offline_leaving_other_entries_intact_and_repeat_returns_404()
    {
        using var factory = new WatchlistFactory();
        using var offline = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler<RejectOutboundHandler>())
                .AddTransient<RejectOutboundHandler>()));
        using var client = offline.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var firstId = (await (await client.PostAsJsonAsync("/api/watchlist", new { title = "Delete Me", imdbId = "tt1234567" }))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        var keepId = (await (await client.PostAsJsonAsync("/api/watchlist", new { title = "Keep Me" }))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var deleteResponse = await client.DeleteAsync($"/api/watchlist/{firstId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
        Assert.Empty(await deleteResponse.Content.ReadAsByteArrayAsync());

        var remaining = (await (await client.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToArray();
        var kept = Assert.Single(remaining);
        Assert.Equal(keepId, kept.GetProperty("id").GetGuid());
        Assert.Equal("Keep Me", kept.GetProperty("title").GetString());

        var repeatResponse = await client.DeleteAsync($"/api/watchlist/{firstId}");
        Assert.Equal(HttpStatusCode.NotFound, repeatResponse.StatusCode);
        Assert.Equal("application/problem+json", repeatResponse.Content.Headers.ContentType?.MediaType);
    }

    [Theory]
    [InlineData("not-a-uuid")]
    [InlineData("00000000-0000-0000-0000-000000000000")]
    public async Task Malformed_route_uuid_returns_400_problem_details(string routeId)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.DeleteAsync($"/api/watchlist/{routeId}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(400, problem.GetProperty("status").GetInt32());
        Assert.True(problem.GetProperty("errors").TryGetProperty("id", out _));
    }

    [Fact]
    public async Task Unknown_and_other_owner_deletes_return_identical_404_and_leave_victim_intact()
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
        var otherOwnerResponse = await clientB.DeleteAsync($"/api/watchlist/{victimId}");
        var unknownResponse = await clientB.DeleteAsync($"/api/watchlist/{Guid.NewGuid()}");

        Assert.Equal(HttpStatusCode.NotFound, otherOwnerResponse.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknownResponse.StatusCode);
        Assert.Equal("application/problem+json", otherOwnerResponse.Content.Headers.ContentType?.MediaType);
        Assert.Equal("application/problem+json", unknownResponse.Content.Headers.ContentType?.MediaType);

        var otherProblem = JsonDocument.Parse(await otherOwnerResponse.Content.ReadAsStringAsync()).RootElement;
        var unknownProblem = JsonDocument.Parse(await unknownResponse.Content.ReadAsStringAsync()).RootElement;
        Assert.Equal(
            unknownProblem.EnumerateObject().Where(p => p.Name != "traceId").OrderBy(p => p.Name).Select(p => $"{p.Name}={p.Value.GetRawText()}"),
            otherProblem.EnumerateObject().Where(p => p.Name != "traceId").OrderBy(p => p.Name).Select(p => $"{p.Name}={p.Value.GetRawText()}"));

        var victimEntry = Assert.Single((await (await clientA.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
        Assert.Equal(victimId, victimEntry.GetProperty("id").GetGuid());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Missing_or_invalid_token_cannot_delete_and_leaves_data_intact(bool invalid)
    {
        using var factory = new WatchlistFactory();
        var owner = Guid.NewGuid();
        using var authed = factory.CreateClient();
        authed.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));
        var id = (await (await authed.PostAsJsonAsync("/api/watchlist", new { title = "Protected" }))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        using var unauthed = factory.CreateClient();
        if (invalid) unauthed.DefaultRequestHeaders.Authorization = new("Bearer", "invalid");
        var response = await unauthed.DeleteAsync($"/api/watchlist/{id}");

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Single((await (await authed.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
    }

    [Fact]
    public async Task Concurrent_deletions_yield_one_204_and_one_404()
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());
        var id = (await (await client.PostAsJsonAsync("/api/watchlist", new { title = "Race Delete" }))
            .Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var responses = await Task.WhenAll(Enumerable.Range(0, 2).Select(_ => Task.Run(() => client.DeleteAsync($"/api/watchlist/{id}"))));

        Assert.Equal(new[] { HttpStatusCode.NoContent, HttpStatusCode.NotFound }, responses.Select(r => r.StatusCode).Order());
        Assert.Empty((await (await client.GetAsync("/api/watchlist")).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray());
    }
}
