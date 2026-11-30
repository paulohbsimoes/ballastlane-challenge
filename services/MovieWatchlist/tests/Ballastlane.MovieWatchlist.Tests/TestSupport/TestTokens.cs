using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;

namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal static class TestTokens
{
    public static string Create(string variant = "valid", Guid? ownerId = null)
    {
        var now = DateTime.UtcNow;
        var subjects = variant switch
        {
            "missing-sub" => Array.Empty<Claim>(),
            "duplicate-sub" => new[] { new Claim("sub", Guid.NewGuid().ToString()), new Claim("sub", Guid.NewGuid().ToString()) },
            "invalid-sub" => [new Claim("sub", "not-a-uuid")],
            "empty-sub" => [new Claim("sub", Guid.Empty.ToString())],
            _ => [new Claim("sub", (ownerId ?? Guid.NewGuid()).ToString())]
        };
        var key = variant == "wrong-key" ? new byte[64] : WatchlistFactory.Key;
        var token = new JwtSecurityToken(
            variant == "wrong-issuer" ? "other" : WatchlistFactory.Issuer,
            variant == "wrong-audience" ? "other" : WatchlistFactory.Audience,
            subjects,
            now.AddMinutes(variant == "future" ? 5 : -10),
            variant == "missing-expiration" ? null : now.AddMinutes(variant == "expired" ? -5 : 10),
            new SigningCredentials(new SymmetricSecurityKey(key), variant == "wrong-algorithm" ? SecurityAlgorithms.HmacSha512 : SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
