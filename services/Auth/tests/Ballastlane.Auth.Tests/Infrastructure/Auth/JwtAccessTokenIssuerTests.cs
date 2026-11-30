using System.IdentityModel.Tokens.Jwt;
using Ballastlane.Auth.Domain;
using Ballastlane.Auth.Infrastructure.Auth;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Tokens;

namespace Ballastlane.Auth.Tests.Infrastructure.Auth;

public sealed class JwtAccessTokenIssuerTests
{
    [Fact]
    public void Issued_token_has_valid_signature_identity_audience_and_lifetime()
    {
        var settings = new JwtSettings(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Auth:Jwt:Issuer"] = "unit-test-issuer",
            ["Auth:Jwt:Audience"] = "unit-test-audience",
            ["Auth:Jwt:SigningKeyBase64"] = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32))
        }).Build());
        var user = new User(Guid.NewGuid(), "person@example.com", "private-password-hash", DateTimeOffset.UtcNow);
        var before = DateTimeOffset.UtcNow.ToUnixTimeSeconds();

        var issued = new JwtAccessTokenIssuer(settings).Issue(user);

        var handler = new JwtSecurityTokenHandler { MapInboundClaims = false };
        var parameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = settings.Issuer,
            ValidateAudience = true,
            ValidAudience = settings.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = settings.SecurityKey,
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            RequireSignedTokens = true,
            RequireExpirationTime = true,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.Zero
        };
        var principal = handler.ValidateToken(issued.Value, parameters, out var validated);
        var token = Assert.IsType<JwtSecurityToken>(validated);
        Assert.Equal(user.Id.ToString(), principal.FindFirst("sub")!.Value);
        Assert.Equal(user.Email, principal.FindFirst("email")!.Value);
        Assert.Equal(SecurityAlgorithms.HmacSha256, token.Header.Alg);
        Assert.Equal(3600, issued.ExpiresIn);
        Assert.Equal(issued.ExpiresIn, (token.ValidTo - token.IssuedAt).TotalSeconds);
        Assert.Equal(token.IssuedAt, token.ValidFrom);
        Assert.InRange(long.Parse(principal.FindFirst("iat")!.Value), before, DateTimeOffset.UtcNow.ToUnixTimeSeconds());
        Assert.DoesNotContain(user.PasswordHash, token.Payload.SerializeToJson());

        parameters.IssuerSigningKey = new SymmetricSecurityKey(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
        Assert.ThrowsAny<SecurityTokenException>(() => handler.ValidateToken(issued.Value, parameters, out _));
    }

    [Fact]
    public void Issued_token_uses_configured_expiration_seconds()
    {
        var settings = new JwtSettings(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Auth:Jwt:Issuer"] = "unit-test-issuer",
            ["Auth:Jwt:Audience"] = "unit-test-audience",
            ["Auth:Jwt:SigningKeyBase64"] = Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32)),
            ["Auth:Jwt:ExpirationSeconds"] = "1800"
        }).Build());
        var user = new User(Guid.NewGuid(), "person@example.com", "hash", DateTimeOffset.UtcNow);

        var issued = new JwtAccessTokenIssuer(settings).Issue(user);
        var decoded = new JwtSecurityTokenHandler().ReadJwtToken(issued.Value);

        Assert.Equal(1800, issued.ExpiresIn);
        Assert.Equal(1800, (decoded.ValidTo - decoded.IssuedAt).TotalSeconds);
    }
}
