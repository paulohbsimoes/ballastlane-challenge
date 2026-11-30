using Ballastlane.Auth.Infrastructure.Auth;
using Microsoft.Extensions.Configuration;

namespace Ballastlane.Auth.Tests.Infrastructure.Auth;

public sealed class JwtSettingsTests
{
    [Theory]
    [InlineData("Issuer", null)]
    [InlineData("Issuer", "")]
    [InlineData("Issuer", "  ")]
    [InlineData("Audience", null)]
    [InlineData("Audience", "")]
    [InlineData("Audience", "  ")]
    public void Missing_or_blank_identity_settings_are_rejected(string name, string? value)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Auth:Jwt:Issuer"] = "issuer",
            ["Auth:Jwt:Audience"] = "audience",
            ["Auth:Jwt:SigningKeyBase64"] = Convert.ToBase64String(new byte[32])
        }).Build();
        configuration[$"Auth:Jwt:{name}"] = value;

        Assert.Throws<InvalidOperationException>(() => new JwtSettings(configuration));
    }

    [Theory]
    [InlineData(32)]
    [InlineData(64)]
    public void Valid_configuration_preserves_identity_and_decodes_key(int keyLength)
    {
        var key = System.Security.Cryptography.RandomNumberGenerator.GetBytes(keyLength);
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Auth:Jwt:Issuer"] = "issuer",
            ["Auth:Jwt:Audience"] = "audience",
            ["Auth:Jwt:SigningKeyBase64"] = Convert.ToBase64String(key)
        }).Build();

        var settings = new JwtSettings(configuration);

        Assert.Equal("issuer", settings.Issuer);
        Assert.Equal("audience", settings.Audience);
        Assert.Equal(key, settings.SigningKey);
        Assert.Equal(key, settings.SecurityKey.Key);
    }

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
