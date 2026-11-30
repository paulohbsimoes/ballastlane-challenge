using Ballastlane.Auth.Infrastructure.Auth;
using Microsoft.Extensions.Configuration;

namespace Ballastlane.Auth.Tests.Infrastructure.Auth;

public sealed class JwtSettingsTests
{
    [Fact]
    public void Jwt_settings_reject_missing_or_short_keys()
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Auth:Jwt:Issuer"] = "issuer",
            ["Auth:Jwt:Audience"] = "audience"
        }).Build();
        Assert.Throws<InvalidOperationException>(() => new JwtSettings(configuration));
        configuration["Auth:Jwt:SigningKeyBase64"] = "not-base64!";
        Assert.Throws<InvalidOperationException>(() => new JwtSettings(configuration));
        configuration["Auth:Jwt:SigningKeyBase64"] = Convert.ToBase64String(new byte[16]);
        Assert.Throws<InvalidOperationException>(() => new JwtSettings(configuration));
    }
}
