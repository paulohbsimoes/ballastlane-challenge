namespace Ballastlane.MovieWatchlist.Api.Cors;

public sealed class CorsSettings
{
    public const string PolicyName = "ConfiguredFrontendCors";

    public IReadOnlyList<string> AllowedOrigins { get; }

    public bool IsEnabled => AllowedOrigins.Count > 0;

    public CorsSettings(IConfiguration configuration)
    {
        var configured = configuration.GetSection("Cors:AllowedOrigins")
            .GetChildren()
            .Select(section => section.Value)
            .Where(value => !string.IsNullOrWhiteSpace(value))
            .Select(value => ValidateOrigin(value!))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        AllowedOrigins = configured;
    }

    private static string ValidateOrigin(string rawOrigin)
    {
        var trimmed = rawOrigin.Trim();
        if (trimmed == "*" || trimmed.EndsWith('/'))
            throw new InvalidOperationException("Cors:AllowedOrigins must contain explicit http or https origins without wildcards or trailing slashes.");

        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) ||
            !string.IsNullOrEmpty(uri.UserInfo) ||
            uri.AbsolutePath != "/" ||
            !string.IsNullOrEmpty(uri.Query) ||
            !string.IsNullOrEmpty(uri.Fragment) ||
            uri.Host.Contains('*'))
        {
            throw new InvalidOperationException("Cors:AllowedOrigins must contain valid http or https origins without paths, queries, fragments, or wildcards.");
        }

        return uri.GetLeftPart(UriPartial.Authority);
    }
}
