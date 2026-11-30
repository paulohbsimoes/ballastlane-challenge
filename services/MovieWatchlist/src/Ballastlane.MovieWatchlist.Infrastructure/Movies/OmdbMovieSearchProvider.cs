using System.Globalization;
using System.Net;
using System.Text.Json;
using Ballastlane.MovieWatchlist.Application.Ports.Movies;
using Ballastlane.MovieWatchlist.Domain;
using Microsoft.Extensions.Logging;

namespace Ballastlane.MovieWatchlist.Infrastructure.Movies;

public sealed class OmdbMovieSearchProvider(
    HttpClient httpClient,
    OmdbSettings settings,
    ILogger<OmdbMovieSearchProvider> logger) : IMovieSearchProvider
{
    public async Task<MovieSearchResult> SearchAsync(string title, int page, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(settings.ApiKey))
            return MovieSearchResult.Failed(MovieSearchFailure.ServiceUnavailable);

        var uri = $"?apikey={Uri.EscapeDataString(settings.ApiKey)}&s={Uri.EscapeDataString(title)}&type=movie&page={page}";
        using var timeoutCts = new CancellationTokenSource(settings.Timeout);
        using var linkedCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken, timeoutCts.Token);

        try
        {
            using var response = await httpClient.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, linkedCts.Token);
            if (response.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
            {
                logger.LogWarning("OMDb search returned status {StatusCode}.", (int)response.StatusCode);
                return MovieSearchResult.Failed(MovieSearchFailure.ServiceUnavailable);
            }
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("OMDb search returned status {StatusCode}.", (int)response.StatusCode);
                return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);
            }

            await using var stream = await response.Content.ReadAsStreamAsync(linkedCts.Token);
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: linkedCts.Token);
            return ParsePayload(document.RootElement);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException)
        {
            logger.LogWarning("OMDb search timed out.");
            return MovieSearchResult.Failed(MovieSearchFailure.Timeout);
        }
        catch (HttpRequestException)
        {
            logger.LogWarning("OMDb search HTTP request failed.");
            return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);
        }
        catch (JsonException)
        {
            logger.LogWarning("OMDb search returned malformed JSON.");
            return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);
        }
    }

    private static MovieSearchResult ParsePayload(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object ||
            !root.TryGetProperty("Response", out var responseProp) ||
            responseProp.ValueKind != JsonValueKind.String)
            return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);

        var responseFlag = responseProp.GetString();
        if (string.Equals(responseFlag, "False", StringComparison.OrdinalIgnoreCase))
            return ParseErrorPayload(root);

        if (!string.Equals(responseFlag, "True", StringComparison.OrdinalIgnoreCase))
            return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);

        if (!root.TryGetProperty("totalResults", out var totalProp) ||
            totalProp.ValueKind != JsonValueKind.String ||
            !int.TryParse(totalProp.GetString(), NumberStyles.None, CultureInfo.InvariantCulture, out var totalResults))
            return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);

        if (!root.TryGetProperty("Search", out var searchProp) || searchProp.ValueKind != JsonValueKind.Array)
            return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);

        var items = new List<MovieSearchItem>();
        foreach (var element in searchProp.EnumerateArray())
        {
            if (element.ValueKind != JsonValueKind.Object ||
                !element.TryGetProperty("Title", out var titleProp) || titleProp.ValueKind != JsonValueKind.String ||
                !element.TryGetProperty("imdbID", out var imdbProp) || imdbProp.ValueKind != JsonValueKind.String)
                return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);

            try
            {
                var normalizedTitle = WatchlistEntry.NormalizeTitle(titleProp.GetString());
                var validImdbId = WatchlistEntry.ValidateImdbId(imdbProp.GetString());
                if (validImdbId is null) return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);
                items.Add(new MovieSearchItem(normalizedTitle, validImdbId));
            }
            catch (ArgumentException)
            {
                return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);
            }
        }

        return MovieSearchResult.Success(items, totalResults);
    }

    private static MovieSearchResult ParseErrorPayload(JsonElement root)
    {
        if (!root.TryGetProperty("Error", out var errorProp) || errorProp.ValueKind != JsonValueKind.String)
            return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);

        var error = errorProp.GetString()?.Trim();
        if (string.IsNullOrEmpty(error))
            return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);

        if (error.Equals("Movie not found!", StringComparison.OrdinalIgnoreCase) ||
            error.Equals("Movie not found", StringComparison.OrdinalIgnoreCase))
            return MovieSearchResult.Success([], 0);

        if (error.Contains("api key", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("limit reached", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("quota", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("rate limit", StringComparison.OrdinalIgnoreCase))
            return MovieSearchResult.Failed(MovieSearchFailure.ServiceUnavailable);

        return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);
    }
}
