using Ballastlane.Auth.Application.Ports.Auth;
using Ballastlane.Auth.Domain;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace Ballastlane.Auth.Infrastructure.Auth;

public sealed class JwtAccessTokenIssuer(JwtSettings settings) : IAccessTokenIssuer
{
    public IssuedAccessToken Issue(User user)
    {
        var now = DateTime.UtcNow;
        var lifetimeSeconds = settings.ExpirationSeconds;
        var credentials = new SigningCredentials(settings.SecurityKey, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            settings.Issuer,
            settings.Audience,
            [new Claim("sub", user.Id.ToString()), new Claim("email", user.Email), new Claim("iat", new DateTimeOffset(now).ToUnixTimeSeconds().ToString(), ClaimValueTypes.Integer64)],
            now,
            now.AddSeconds(lifetimeSeconds),
            credentials);
        return new(new JwtSecurityTokenHandler().WriteToken(token), lifetimeSeconds);
    }
}
