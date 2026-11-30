using System.Globalization;
using Microsoft.IdentityModel.Tokens;
using Microsoft.Extensions.Configuration;

namespace Ballastlane.Auth.Infrastructure.Auth;

public sealed class JwtSettings
{
    public const string SectionName = "Auth:Jwt";
    public const int DefaultExpirationSeconds = 3600;
    public const int MinExpirationSeconds = 1;
    public const int MaxExpirationSeconds = 86400;

    public string Issuer { get; }
    public string Audience { get; }
    public byte[] SigningKey { get; }
    public int ExpirationSeconds { get; }

    public JwtSettings(IConfiguration configuration)
    {
        Issuer = configuration[$"{SectionName}:Issuer"] ?? throw new InvalidOperationException("Auth:Jwt:Issuer is required.");
        Audience = configuration[$"{SectionName}:Audience"] ?? throw new InvalidOperationException("Auth:Jwt:Audience is required.");
        var encoded = configuration[$"{SectionName}:SigningKeyBase64"] ?? throw new InvalidOperationException("Auth:Jwt:SigningKeyBase64 is required.");
        try { SigningKey = Convert.FromBase64String(encoded); }
        catch (FormatException exception) { throw new InvalidOperationException("Auth:Jwt:SigningKeyBase64 must be valid base64.", exception); }
        if (string.IsNullOrWhiteSpace(Issuer) || string.IsNullOrWhiteSpace(Audience) || SigningKey.Length < 32)
            throw new InvalidOperationException("JWT issuer and audience are required and the signing key must contain at least 32 bytes.");

        var rawExpiration = configuration[$"{SectionName}:ExpirationSeconds"];
        if (string.IsNullOrWhiteSpace(rawExpiration))
        {
            ExpirationSeconds = DefaultExpirationSeconds;
        }
        else if (!int.TryParse(rawExpiration.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) ||
                 parsed is < MinExpirationSeconds or > MaxExpirationSeconds)
        {
            throw new InvalidOperationException($"Auth:Jwt:ExpirationSeconds must be a whole number between {MinExpirationSeconds} and {MaxExpirationSeconds}.");
        }
        else
        {
            ExpirationSeconds = parsed;
        }
    }

    public SymmetricSecurityKey SecurityKey => new(SigningKey);
}
