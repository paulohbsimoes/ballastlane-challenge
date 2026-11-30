using System.Net;
using System.Text;
using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Infrastructure;
using Ballastlane.MovieWatchlist.Infrastructure.Movies;
using Ballastlane.MovieWatchlist.Tests.TestSupport;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;

namespace Ballastlane.MovieWatchlist.Tests.Infrastructure.Movies;

public sealed class OmdbMovieSearchProviderTests
{
    private static OmdbMovieSearchProvider CreateProvider(
        HttpMessageHandler handler,
        string? apiKey = "test-key",
        TimeSpan? timeout = null)
    {
        var client = new HttpClient(handler) { BaseAddress = new Uri("https://www.omdbapi.com/"), Timeout = Timeout.InfiniteTimeSpan };
        return new OmdbMovieSearchProvider(client, new OmdbSettings(apiKey, timeout), NullLogger<OmdbMovieSearchProvider>.Instance);
    }

    private static HttpResponseMessage JsonResponse(string json, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task Encodes_query_sends_movie_filter_and_page_and_maps_matches_only()
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse("""
            {
              "Response": "True",
              "totalResults": "42",
              "Search": [
                { "Title": "  Fast & Furious  ", "Year": "2009", "imdbID": "tt1013752", "Type": "movie", "Poster": "https://example.com/a.jpg" },
                { "Title": "2 Fast 2 Furious", "Year": "2003", "imdbID": "tt0322259", "Type": "movie", "Poster": "N/A" }
              ]
            }
            """)));
        var provider = CreateProvider(handler, apiKey: "k+1/2=3&4");

        var result = await provider.SearchAsync("Fast & Furious? 100%", 3, default);

        Assert.Null(result.Failure);
        Assert.Equal(42, result.TotalResults);
        Assert.Equal(
            [
                new MovieSearchItem("Fast & Furious", "tt1013752", 2009, "https://example.com/a.jpg"),
                new MovieSearchItem("2 Fast 2 Furious", "tt0322259", 2003, null)
            ],
            result.Items);

        var request = Assert.Single(handler.Requests);
        Assert.Equal(HttpMethod.Get, request.Method);
        Assert.Equal("https", request.RequestUri!.Scheme);
        Assert.Equal("www.omdbapi.com", request.RequestUri.Host);
        Assert.Contains("apikey=k%2B1%2F2%3D3%264", request.RequestUri.Query);
        Assert.Contains("s=Fast%20%26%20Furious%3F%20100%25", request.RequestUri.Query);
        Assert.Contains("type=movie", request.RequestUri.Query);
        Assert.Contains("page=3", request.RequestUri.Query);
    }

    [Theory]
    [InlineData("Movie not found!")]
    [InlineData("movie not found")]
    public async Task Explicit_not_found_maps_to_empty_success_result(string message)
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse($$"""{"Response":"False","Error":"{{message}}"}""")));
        var provider = CreateProvider(handler);

        var result = await provider.SearchAsync("NoSuchMovie", 1, default);

        Assert.Null(result.Failure);
        Assert.Equal(0, result.TotalResults);
        Assert.Empty(result.Items!);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Missing_api_key_returns_service_unavailable_without_sending_request(string? apiKey)
    {
        var handler = new StubHttpMessageHandler((_, _) => throw new InvalidOperationException("Must not send request."));
        var provider = CreateProvider(handler, apiKey: apiKey);

        var result = await provider.SearchAsync("Matrix", 1, default);

        Assert.Equal(MovieSearchFailure.ServiceUnavailable, result.Failure);
        Assert.Empty(handler.Requests);
    }

    [Theory]
    [InlineData(HttpStatusCode.TooManyRequests, "{}")]
    [InlineData(HttpStatusCode.Unauthorized, """{"Response":"False","Error":"Invalid API key!"}""")]
    [InlineData(HttpStatusCode.Forbidden, """{"Response":"False","Error":"Access denied"}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"Invalid API key!"}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"No API key provided."}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"Request limit reached!"}""")]
    public async Task Credential_quota_and_429_errors_map_to_service_unavailable(HttpStatusCode status, string body)
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse(body, status)));
        var provider = CreateProvider(handler);

        var result = await provider.SearchAsync("Matrix", 1, default);

        Assert.Equal(MovieSearchFailure.ServiceUnavailable, result.Failure);
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError, "server error")]
    [InlineData(HttpStatusCode.BadGateway, "bad gateway")]
    [InlineData(HttpStatusCode.ServiceUnavailable, "down")]
    [InlineData(HttpStatusCode.NotFound, "not found")]
    [InlineData(HttpStatusCode.OK, "{broken json")]
    [InlineData(HttpStatusCode.OK, "[]")]
    [InlineData(HttpStatusCode.OK, "{}")]
    [InlineData(HttpStatusCode.OK, """{"Response":"Maybe"}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"False"}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"Too many results."}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"Something broke."}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"True","Search":[]}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"True","totalResults":"-1","Search":[]}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"True","totalResults":"abc","Search":[]}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"True","totalResults":"1"}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"True","totalResults":"2","Search":[{"Title":"Good","imdbID":"tt1234567"},{"Title":"   ","imdbID":"tt7654321"}]}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"True","totalResults":"2","Search":[{"Title":"Good","imdbID":"tt1234567"},{"Title":"Bad ID","imdbID":"TT7654321"}]}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"True","totalResults":"1","Search":[{"Title":"Missing ID"}]}""")]
    [InlineData(HttpStatusCode.OK, """{"Response":"True","totalResults":"1","Search":[{"imdbID":"tt1234567"}]}""")]
    public async Task Invalid_payloads_invalid_metadata_unknown_errors_and_http_failures_map_to_bad_gateway(HttpStatusCode status, string body)
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse(body, status)));
        var provider = CreateProvider(handler);

        var result = await provider.SearchAsync("Matrix", 1, default);

        Assert.Equal(MovieSearchFailure.BadGateway, result.Failure);
        Assert.Null(result.Items);
    }

    [Fact]
    public async Task Overlong_upstream_title_fails_with_bad_gateway_not_partial_success()
    {
        var overlong = new string('A', 201);
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse($$"""
            {
              "Response": "True",
              "totalResults": "2",
              "Search": [
                { "Title": "Valid", "imdbID": "tt1234567" },
                { "Title": "{{overlong}}", "imdbID": "tt7654321" }
              ]
            }
            """)));
        var provider = CreateProvider(handler);

        var result = await provider.SearchAsync("Valid", 1, default);

        Assert.Equal(MovieSearchFailure.BadGateway, result.Failure);
        Assert.Null(result.Items);
    }

    [Fact]
    public async Task Network_exception_maps_to_bad_gateway()
    {
        var handler = new StubHttpMessageHandler((_, _) => throw new HttpRequestException("Network failure"));
        var provider = CreateProvider(handler);

        var result = await provider.SearchAsync("Matrix", 1, default);

        Assert.Equal(MovieSearchFailure.BadGateway, result.Failure);
    }

    [Fact]
    public async Task Upstream_timeout_maps_to_timeout_without_waiting_ten_seconds()
    {
        var handler = new StubHttpMessageHandler(async (_, ct) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(30), ct);
            return JsonResponse("{}");
        });
        var provider = CreateProvider(handler, timeout: TimeSpan.FromMilliseconds(50));

        var result = await provider.SearchAsync("Matrix", 1, default);

        Assert.Equal(MovieSearchFailure.Timeout, result.Failure);
    }

    [Fact]
    public async Task Client_cancellation_propagates_and_is_not_mapped_to_timeout()
    {
        var handler = new StubHttpMessageHandler(async (_, ct) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(30), ct);
            return JsonResponse("{}");
        });
        var provider = CreateProvider(handler, timeout: TimeSpan.FromSeconds(10));
        using var cts = new CancellationTokenSource(TimeSpan.FromMilliseconds(30));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => provider.SearchAsync("Matrix", 1, cts.Token));
    }

    [Fact]
    public async Task Logs_never_expose_api_key_or_credential_bearing_url()
    {
        const string sentinelKey = "SENTINEL-OMDB-SECRET-KEY-99999";
        var dbPath = Path.Combine(Path.GetTempPath(), $"watchlist-omdb-log-{Guid.NewGuid():N}.db");
        var loggerProvider = new CapturingLoggerProvider();
        var stubHandler = new StubHttpMessageHandler((req, _) =>
        {
            if (req.RequestUri!.Query.Contains("fail"))
                throw new HttpRequestException($"Failed calling {req.RequestUri}");
            if (req.RequestUri.Query.Contains("err"))
                return Task.FromResult(JsonResponse("server error", HttpStatusCode.InternalServerError));
            return Task.FromResult(JsonResponse("""{"Response":"True","totalResults":"1","Search":[{"Title":"Matrix","imdbID":"tt0133093"}]}"""));
        });

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:AppDb"] = $"Data Source={dbPath};Pooling=False",
                ["Omdb:ApiKey"] = sentinelKey
            })
            .Build();

        var services = new ServiceCollection();
        services.AddLogging(logging =>
        {
            logging.SetMinimumLevel(LogLevel.Trace);
            logging.AddProvider(loggerProvider);
        });
        services.AddInfrastructure(config);
        services.ConfigureHttpClientDefaults(http => http.ConfigurePrimaryHttpMessageHandler(() => stubHandler));

        await using var sp = services.BuildServiceProvider();
        var provider = sp.GetRequiredService<IMovieSearchProvider>();

        Assert.Null((await provider.SearchAsync("Matrix", 1, default)).Failure);
        Assert.Equal(MovieSearchFailure.BadGateway, (await provider.SearchAsync("fail", 1, default)).Failure);
        Assert.Equal(MovieSearchFailure.BadGateway, (await provider.SearchAsync("err", 1, default)).Failure);

        foreach (var entry in loggerProvider.Entries)
        {
            Assert.DoesNotContain(sentinelKey, entry, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("apikey=", entry, StringComparison.OrdinalIgnoreCase);
            Assert.DoesNotContain("omdbapi.com/?", entry, StringComparison.OrdinalIgnoreCase);
        }
    }

    [Fact]
    public async Task Search_gracefully_handles_year_ranges_and_malformed_optional_metadata()
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse("""
            {
              "Response": "True",
              "totalResults": "2",
              "Search": [
                { "Title": "Range Film", "Year": "1999–2003", "imdbID": "tt1013752", "Poster": "not-a-url" },
                { "Title": "Missing Meta", "Year": "N/A", "imdbID": "tt0322259", "Poster": "ftp://bad.example/a.jpg" }
              ]
            }
            """)));
        var provider = CreateProvider(handler);

        var result = await provider.SearchAsync("Film", 1, default);

        Assert.Null(result.Failure);
        Assert.Equal(
            [
                new MovieSearchItem("Range Film", "tt1013752", 1999, null),
                new MovieSearchItem("Missing Meta", "tt0322259", null, null)
            ],
            result.Items);
    }

    [Fact]
    public async Task Details_lookup_parses_year_director_and_poster_and_normalizes_na_values()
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
                      "Director": "  Lana Wachowski, Lilly Wachowski  ",
                      "Poster": "https://example.com/matrix.jpg"
                    }
                    """));
            }
            return Task.FromResult(JsonResponse("""
                {
                  "Response": "True",
                  "Title": "Unknown",
                  "Year": "N/A",
                  "Director": "N/A",
                  "Poster": "N/A"
                }
                """));
        });
        var provider = CreateProvider(handler);

        var matrix = await provider.GetByImdbIdAsync("tt0133093", default);
        Assert.Equal(new MovieDetails(1999, "Lana Wachowski, Lilly Wachowski", "https://example.com/matrix.jpg"), matrix);
        Assert.Contains("i=tt0133093", handler.Requests[0].RequestUri!.Query);
        Assert.Contains("type=movie", handler.Requests[0].RequestUri!.Query);

        var missing = await provider.GetByImdbIdAsync("tt9999999", default);
        Assert.Equal(new MovieDetails(null, null, null), missing);
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError, "server error")]
    [InlineData(HttpStatusCode.TooManyRequests, "{}")]
    [InlineData(HttpStatusCode.OK, "{broken")]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"Movie not found!"}""")]
    public async Task Details_lookup_returns_null_on_upstream_errors(HttpStatusCode status, string body)
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse(body, status)));
        var provider = CreateProvider(handler);

        Assert.Null(await provider.GetByImdbIdAsync("tt0133093", default));
    }

    [Fact]
    public async Task Details_lookup_skips_request_when_api_key_missing_and_returns_null_on_timeout()
    {
        var noKeyHandler = new StubHttpMessageHandler((_, _) => throw new InvalidOperationException("Must not send"));
        var noKeyProvider = CreateProvider(noKeyHandler, apiKey: "");
        Assert.Null(await noKeyProvider.GetByImdbIdAsync("tt0133093", default));
        Assert.Empty(noKeyHandler.Requests);

        var slowHandler = new StubHttpMessageHandler(async (_, ct) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(30), ct);
            return JsonResponse("{}");
        });
        var slowProvider = CreateProvider(slowHandler, timeout: TimeSpan.FromMilliseconds(50));
        Assert.Null(await slowProvider.GetByImdbIdAsync("tt0133093", default));
    }

    [Fact]
    public async Task Details_lookup_propagates_caller_cancellation()
    {
        var handler = new StubHttpMessageHandler(async (_, ct) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(30), ct);
            return JsonResponse("{}");
        });
        var provider = CreateProvider(handler, timeout: TimeSpan.FromSeconds(10));
        using var cts = new CancellationTokenSource(TimeSpan.FromMilliseconds(30));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => provider.GetByImdbIdAsync("tt0133093", cts.Token));
    }

    [Fact]
    public async Task Title_cover_lookup_sends_title_and_optional_year_and_maps_not_found_and_failures()
    {
        var handler = new StubHttpMessageHandler((req, _) =>
        {
            var q = req.RequestUri!.Query;
            if (q.Contains("t=Arrival"))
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
            if (q.Contains("t=Missing"))
            {
                return Task.FromResult(JsonResponse("""{"Response":"False","Error":"Movie not found!"}"""));
            }
            return Task.FromResult(JsonResponse("""{"Response":"False","Error":"Request limit reached!"}"""));
        });
        var provider = CreateProvider(handler);

        var found = await provider.LookupByTitleAsync("Arrival", 2016, default);
        Assert.Null(found.Failure);
        Assert.Equal(new MovieDetails(2016, "Denis Villeneuve", "https://example.com/arrival.jpg"), found.Details);
        Assert.Contains("t=Arrival", handler.Requests[0].RequestUri!.Query);
        Assert.Contains("y=2016", handler.Requests[0].RequestUri!.Query);
        Assert.Contains("type=movie", handler.Requests[0].RequestUri!.Query);

        var missing = await provider.LookupByTitleAsync("Missing", null, default);
        Assert.Null(missing.Failure);
        Assert.Null(missing.Details);
        Assert.DoesNotContain("&y=", handler.Requests[1].RequestUri!.Query);

        var rateLimited = await provider.LookupByTitleAsync("Quota", null, default);
        Assert.Equal(MovieSearchFailure.ServiceUnavailable, rateLimited.Failure);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Title_cover_lookup_skips_request_when_api_key_missing(string? apiKey)
    {
        var handler = new StubHttpMessageHandler((_, _) => throw new InvalidOperationException("Must not send"));
        var provider = CreateProvider(handler, apiKey: apiKey);

        var result = await provider.LookupByTitleAsync("Arrival", 2016, default);

        Assert.Equal(MovieSearchFailure.ServiceUnavailable, result.Failure);
        Assert.Empty(handler.Requests);
    }

    [Theory]
    [InlineData(HttpStatusCode.TooManyRequests, "{}", MovieSearchFailure.ServiceUnavailable)]
    [InlineData(HttpStatusCode.Unauthorized, """{"Response":"False","Error":"Invalid API key!"}""", MovieSearchFailure.ServiceUnavailable)]
    [InlineData(HttpStatusCode.Forbidden, """{"Response":"False","Error":"Access denied"}""", MovieSearchFailure.ServiceUnavailable)]
    [InlineData(HttpStatusCode.InternalServerError, "server error", MovieSearchFailure.BadGateway)]
    [InlineData(HttpStatusCode.OK, "{broken json", MovieSearchFailure.BadGateway)]
    [InlineData(HttpStatusCode.OK, "[]", MovieSearchFailure.BadGateway)]
    [InlineData(HttpStatusCode.OK, "{}", MovieSearchFailure.BadGateway)]
    [InlineData(HttpStatusCode.OK, """{"Response":"Maybe"}""", MovieSearchFailure.BadGateway)]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"   "}""", MovieSearchFailure.BadGateway)]
    [InlineData(HttpStatusCode.OK, """{"Response":"False","Error":"Unexpected upstream error"}""", MovieSearchFailure.BadGateway)]
    public async Task Title_cover_lookup_maps_http_and_payload_errors(HttpStatusCode status, string body, MovieSearchFailure expected)
    {
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse(body, status)));
        var provider = CreateProvider(handler);

        var result = await provider.LookupByTitleAsync("Arrival", null, default);

        Assert.Equal(expected, result.Failure);
        Assert.Null(result.Details);
    }

    [Fact]
    public async Task Title_cover_lookup_handles_network_timeout_and_caller_cancellation()
    {
        var networkProvider = CreateProvider(new StubHttpMessageHandler((_, _) => throw new HttpRequestException("Network failure")));
        Assert.Equal(MovieSearchFailure.BadGateway, (await networkProvider.LookupByTitleAsync("Arrival", null, default)).Failure);

        var slowHandler = new StubHttpMessageHandler(async (_, ct) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(30), ct);
            return JsonResponse("{}");
        });
        var timeoutProvider = CreateProvider(slowHandler, timeout: TimeSpan.FromMilliseconds(50));
        Assert.Equal(MovieSearchFailure.Timeout, (await timeoutProvider.LookupByTitleAsync("Arrival", null, default)).Failure);

        var cancelProvider = CreateProvider(slowHandler, timeout: TimeSpan.FromSeconds(10));
        using var cts = new CancellationTokenSource(TimeSpan.FromMilliseconds(30));
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => cancelProvider.LookupByTitleAsync("Arrival", null, cts.Token));
    }

    [Fact]
    public async Task Details_lookup_handles_network_exception_and_invalid_optional_fields()
    {
        var networkProvider = CreateProvider(new StubHttpMessageHandler((_, _) => throw new HttpRequestException("Network failure")));
        Assert.Null(await networkProvider.GetByImdbIdAsync("tt0133093", default));

        var overlongDirector = new string('D', 201);
        var handler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse($$"""
            {
              "Response": "True",
              "Title": "Edge Case",
              "Year": "1800",
              "Director": "{{overlongDirector}}",
              "Poster": "not-a-valid-url"
            }
            """)));
        var provider = CreateProvider(handler);

        var details = await provider.GetByImdbIdAsync("tt0133093", default);
        Assert.Equal(new MovieDetails(null, null, null), details);

        var shortYearHandler = new StubHttpMessageHandler((_, _) => Task.FromResult(JsonResponse("""
            {
              "Response": "True",
              "Title": "Short Year",
              "Year": "99",
              "Director": 123
            }
            """)));
        var shortYearDetails = await CreateProvider(shortYearHandler).GetByImdbIdAsync("tt0133093", default);
        Assert.Equal(new MovieDetails(null, null, null), shortYearDetails);
    }
}
