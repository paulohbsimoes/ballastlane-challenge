using Microsoft.IdentityModel.Tokens;

namespace Ballastlane.MovieWatchlist.Api.Auth;

internal sealed class JwtSettings
{
    public string Issuer { get; }
    public string Audience { get; }
    public SymmetricSecurityKey SecurityKey { get; }

    public JwtSettings(IConfiguration configuration)
    {
        Issuer = configuration["Auth:Jwt:Issuer"] ?? "";
        Audience = configuration["Auth:Jwt:Audience"] ?? "";
        if (string.IsNullOrWhiteSpace(Issuer) || string.IsNullOrWhiteSpace(Audience))
            throw new InvalidOperationException("Auth:Jwt:Issuer and Auth:Jwt:Audience are required.");
        byte[] key;
        try { key = Convert.FromBase64String(configuration["Auth:Jwt:SigningKeyBase64"] ?? ""); }
        catch (FormatException) { throw new InvalidOperationException("Auth:Jwt:SigningKeyBase64 must be valid base64."); }
        if (key.Length < 32)
            throw new InvalidOperationException("Auth:Jwt:SigningKeyBase64 must contain at least 32 decoded bytes.");
        SecurityKey = new(key);
    }
}
