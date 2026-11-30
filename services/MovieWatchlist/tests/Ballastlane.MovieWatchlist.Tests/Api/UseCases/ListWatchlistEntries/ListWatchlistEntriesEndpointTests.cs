using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Ballastlane.MovieWatchlist.Application.Ports.Watchlist;
using Ballastlane.MovieWatchlist.Domain;
using Ballastlane.MovieWatchlist.Tests.TestSupport;
using Microsoft.Extensions.DependencyInjection;

namespace Ballastlane.MovieWatchlist.Tests.Api.UseCases.ListWatchlistEntries;

public sealed class ListWatchlistEntriesEndpointTests
{
    [Fact]
    public async Task Empty_watchlist_returns_empty_json_array()
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create());

        var response = await client.GetAsync("/api/watchlist");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var items = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Array, items.ValueKind);
        Assert.Empty(items.EnumerateArray());
    }

    [Fact]
    public async Task Returns_only_owners_entries_in_deterministic_order_with_exact_public_fields()
    {
        using var factory = new WatchlistFactory();
        var ownerA = Guid.NewGuid();
        var ownerB = Guid.NewGuid();
        var tieTime = new DateTimeOffset(2026, 5, 1, 12, 0, 0, TimeSpan.Zero);
        var idLow = Guid.Parse("00000000-0000-0000-0000-000000000001");
        var idHigh = Guid.Parse("ffffffff-ffff-ffff-ffff-ffffffffffff");
        var idEarlier = Guid.Parse("cccccccc-cccc-cccc-cccc-cccccccccccc");

        using (var scope = factory.Services.CreateScope())
        {
            var repo = scope.ServiceProvider.GetRequiredService<IWatchlistRepository>();
            await repo.AddAsync(WatchlistEntry.Create(idHigh, ownerA, "Tie High", "tt1234567", tieTime), default);
            await repo.AddAsync(WatchlistEntry.Create(idLow, ownerA, "Tie Low", null, tieTime), default);
            await repo.AddAsync(WatchlistEntry.Create(idEarlier, ownerA, "Earlier Manual", null, tieTime.AddSeconds(-5)), default);
            await repo.AddAsync(WatchlistEntry.Create(Guid.NewGuid(), ownerB, "Other Owner Movie", "tt1234567", tieTime.AddSeconds(-10)), default);
        }

        using var clientA = factory.CreateClient();
        clientA.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: ownerA));
        var responseA = await clientA.GetAsync($"/api/watchlist?ownerId={ownerB}&userId={ownerB}");

        Assert.Equal(HttpStatusCode.OK, responseA.StatusCode);
        var itemsA = (await responseA.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToArray();
        Assert.Equal(3, itemsA.Length);
        Assert.Equal(new[] { idEarlier, idLow, idHigh }, itemsA.Select(x => x.GetProperty("id").GetGuid()));
        Assert.Equal(new[] { "Earlier Manual", "Tie Low", "Tie High" }, itemsA.Select(x => x.GetProperty("title").GetString()));
        Assert.Equal(new[] { "planned", "planned", "planned" }, itemsA.Select(x => x.GetProperty("status").GetString()));
        Assert.Equal(new string?[] { null, null, "tt1234567" }, itemsA.Select(x => x.GetProperty("imdbId").GetString()));
        foreach (var item in itemsA)
            Assert.Equal(new[] { "director", "id", "imdbId", "posterUrl", "status", "title", "year" }, item.EnumerateObject().Select(p => p.Name).Order());

        using var bodyRequest = new HttpRequestMessage(HttpMethod.Get, "/api/watchlist")
        {
            Content = new StringContent(JsonSerializer.Serialize(new { ownerId = ownerB }), Encoding.UTF8, "application/json")
        };
        var bodyResponse = await clientA.SendAsync(bodyRequest);
        Assert.Equal(HttpStatusCode.OK, bodyResponse.StatusCode);
        var bodyItems = (await bodyResponse.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToArray();
        Assert.Equal(new[] { idEarlier, idLow, idHigh }, bodyItems.Select(x => x.GetProperty("id").GetGuid()));

        using var clientB = factory.CreateClient();
        clientB.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: ownerB));
        var responseB = await clientB.GetAsync("/api/watchlist");
        Assert.Equal(HttpStatusCode.OK, responseB.StatusCode);
        var itemsB = (await responseB.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToArray();
        var onlyB = Assert.Single(itemsB);
        Assert.Equal("Other Owner Movie", onlyB.GetProperty("title").GetString());
        Assert.Equal("tt1234567", onlyB.GetProperty("imdbId").GetString());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Missing_or_invalid_token_cannot_list(bool invalid)
    {
        using var factory = new WatchlistFactory();
        using var client = factory.CreateClient();
        if (invalid) client.DefaultRequestHeaders.Authorization = new("Bearer", "invalid");

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/watchlist")).StatusCode);
    }

    [Fact]
    public async Task Reopening_host_and_database_preserves_entries_offline_without_omdb()
    {
        var dbPath = Path.Combine(Path.GetTempPath(), $"watchlist-reopen-{Guid.NewGuid():N}.db");
        var owner = Guid.NewGuid();
        try
        {
            Guid manualId;
            Guid importedId;
            using (var firstFactory = new WatchlistFactory(new() { ["ConnectionStrings:AppDb"] = $"Data Source={dbPath};Pooling=False" }))
            using (var client = firstFactory.CreateClient())
            {
                client.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));
                var r1 = await client.PostAsJsonAsync("/api/watchlist", new { title = "Manual Movie" });
                var r2 = await client.PostAsJsonAsync("/api/watchlist", new { title = "Imported Movie", imdbId = "tt7654321" });
                Assert.Equal(HttpStatusCode.Created, r1.StatusCode);
                Assert.Equal(HttpStatusCode.Created, r2.StatusCode);
                manualId = (await r1.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
                importedId = (await r2.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
            }

            using var reopenedFactory = new WatchlistFactory(new() { ["ConnectionStrings:AppDb"] = $"Data Source={dbPath};Pooling=False" });
            using var offline = reopenedFactory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
                services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler<RejectOutboundHandler>())
                    .AddTransient<RejectOutboundHandler>()));
            using var reopenedClient = offline.CreateClient();
            reopenedClient.DefaultRequestHeaders.Authorization = new("Bearer", TestTokens.Create(ownerId: owner));

            var listResponse = await reopenedClient.GetAsync("/api/watchlist");
            Assert.Equal(HttpStatusCode.OK, listResponse.StatusCode);
            var items = (await listResponse.Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToArray();
            Assert.Equal(new[] { manualId, importedId }, items.Select(x => x.GetProperty("id").GetGuid()));
        }
        finally
        {
            if (File.Exists(dbPath)) File.Delete(dbPath);
        }
    }
}
