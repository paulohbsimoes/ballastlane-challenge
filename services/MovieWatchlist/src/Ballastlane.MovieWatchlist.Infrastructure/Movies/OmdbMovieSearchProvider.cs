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
    ILogger<OmdbMovieSearchProvider> logger) : IMovieSearchProvider, IMovieDetailsProvider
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

    public async Task<MovieDetails?> GetByImdbIdAsync(string imdbId, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(settings.ApiKey))
            return null;

        var uri = $"?apikey={Uri.EscapeDataString(settings.ApiKey)}&i={Uri.EscapeDataString(imdbId)}&type=movie";
        using var timeoutCts = new CancellationTokenSource(settings.Timeout);
        using var linkedCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken, timeoutCts.Token);

        try
        {
            using var response = await httpClient.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, linkedCts.Token);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("OMDb detail lookup returned status {StatusCode}.", (int)response.StatusCode);
                return null;
            }

            await using var stream = await response.Content.ReadAsStreamAsync(linkedCts.Token);
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: linkedCts.Token);
            return ParseDetailsPayload(document.RootElement);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException)
        {
            logger.LogWarning("OMDb detail lookup timed out.");
            return null;
        }
        catch (HttpRequestException)
        {
            logger.LogWarning("OMDb detail lookup HTTP request failed.");
            return null;
        }
        catch (JsonException)
        {
            logger.LogWarning("OMDb detail lookup returned malformed JSON.");
            return null;
        }
    }

    public async Task<MovieCoverLookupResult> LookupByTitleAsync(string title, int? year, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(settings.ApiKey))
            return MovieCoverLookupResult.Failed(MovieSearchFailure.ServiceUnavailable);

        var uri = $"?apikey={Uri.EscapeDataString(settings.ApiKey)}&t={Uri.EscapeDataString(title)}&type=movie";
        if (year is not null)
            uri += $"&y={year.Value.ToString(CultureInfo.InvariantCulture)}";

        using var timeoutCts = new CancellationTokenSource(settings.Timeout);
        using var linkedCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken, timeoutCts.Token);

        try
        {
            using var response = await httpClient.GetAsync(uri, HttpCompletionOption.ResponseHeadersRead, linkedCts.Token);
            if (response.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden)
            {
                logger.LogWarning("OMDb cover lookup returned status {StatusCode}.", (int)response.StatusCode);
                return MovieCoverLookupResult.Failed(MovieSearchFailure.ServiceUnavailable);
            }
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("OMDb cover lookup returned status {StatusCode}.", (int)response.StatusCode);
                return MovieCoverLookupResult.Failed(MovieSearchFailure.BadGateway);
            }

            await using var stream = await response.Content.ReadAsStreamAsync(linkedCts.Token);
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: linkedCts.Token);
            return ParseCoverLookupPayload(document.RootElement);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException)
        {
            logger.LogWarning("OMDb cover lookup timed out.");
            return MovieCoverLookupResult.Failed(MovieSearchFailure.Timeout);
        }
        catch (HttpRequestException)
        {
            logger.LogWarning("OMDb cover lookup HTTP request failed.");
            return MovieCoverLookupResult.Failed(MovieSearchFailure.BadGateway);
        }
        catch (JsonException)
        {
            logger.LogWarning("OMDb cover lookup returned malformed JSON.");
            return MovieCoverLookupResult.Failed(MovieSearchFailure.BadGateway);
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
                var year = TryParseOptionalYear(element);
                var posterUrl = TryParseOptionalPosterUrl(element);
                items.Add(new MovieSearchItem(normalizedTitle, validImdbId, year, posterUrl));
            }
            catch (ArgumentException)
            {
                return MovieSearchResult.Failed(MovieSearchFailure.BadGateway);
            }
        }

        return MovieSearchResult.Success(items, totalResults);
    }

    private static MovieDetails? ParseDetailsPayload(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object ||
            !root.TryGetProperty("Response", out var responseProp) ||
            responseProp.ValueKind != JsonValueKind.String ||
            !string.Equals(responseProp.GetString(), "True", StringComparison.OrdinalIgnoreCase))
            return null;

        var year = TryParseOptionalYear(root);
        var director = TryParseOptionalDirector(root);
        var posterUrl = TryParseOptionalPosterUrl(root);
        return new MovieDetails(year, director, posterUrl);
    }

    private static MovieCoverLookupResult ParseCoverLookupPayload(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object ||
            !root.TryGetProperty("Response", out var responseProp) ||
            responseProp.ValueKind != JsonValueKind.String)
            return MovieCoverLookupResult.Failed(MovieSearchFailure.BadGateway);

        var responseFlag = responseProp.GetString();
        if (string.Equals(responseFlag, "False", StringComparison.OrdinalIgnoreCase))
        {
            var errorResult = ParseErrorPayload(root);
            return errorResult.Failure is not null
                ? MovieCoverLookupResult.Failed(errorResult.Failure.Value)
                : MovieCoverLookupResult.Success(null);
        }

        if (!string.Equals(responseFlag, "True", StringComparison.OrdinalIgnoreCase))
            return MovieCoverLookupResult.Failed(MovieSearchFailure.BadGateway);

        return MovieCoverLookupResult.Success(new MovieDetails(
            TryParseOptionalYear(root),
            TryParseOptionalDirector(root),
            TryParseOptionalPosterUrl(root)));
    }

    private static int? TryParseOptionalYear(JsonElement element)
    {
        if (!element.TryGetProperty("Year", out var yearProp) || yearProp.ValueKind != JsonValueKind.String)
            return null;

        var raw = yearProp.GetString()?.Trim();
        if (string.IsNullOrEmpty(raw) || raw.Length < 4 || string.Equals(raw, "N/A", StringComparison.OrdinalIgnoreCase))
            return null;

        var prefix = raw.AsSpan(0, 4);
        if (prefix.ContainsAnyExceptInRange('0', '9') ||
            !int.TryParse(prefix, NumberStyles.None, CultureInfo.InvariantCulture, out var parsed) ||
            parsed is < WatchlistEntry.MinYear or > WatchlistEntry.MaxYear)
            return null;

        return parsed;
    }

    private static string? TryParseOptionalDirector(JsonElement element)
    {
        if (!element.TryGetProperty("Director", out var directorProp) || directorProp.ValueKind != JsonValueKind.String)
            return null;

        var raw = directorProp.GetString()?.Trim();
        if (string.IsNullOrEmpty(raw) || string.Equals(raw, "N/A", StringComparison.OrdinalIgnoreCase))
            return null;

        try
        {
            return WatchlistEntry.NormalizeDirector(raw);
        }
        catch (ArgumentException)
        {
            return null;
        }
    }

    private static string? TryParseOptionalPosterUrl(JsonElement element)
    {
        if (!element.TryGetProperty("Poster", out var posterProp) || posterProp.ValueKind != JsonValueKind.String)
            return null;

        var raw = posterProp.GetString()?.Trim();
        if (string.IsNullOrEmpty(raw) || string.Equals(raw, "N/A", StringComparison.OrdinalIgnoreCase))
            return null;

        try
        {
            return WatchlistEntry.ValidatePosterUrl(raw);
        }
        catch (ArgumentException)
        {
            return null;
        }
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
