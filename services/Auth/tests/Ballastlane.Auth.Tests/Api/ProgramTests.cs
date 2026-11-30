using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Ballastlane.Auth.Domain;
using Ballastlane.Auth.Infrastructure;
using Ballastlane.Auth.Infrastructure.Auth;
using Ballastlane.Auth.Tests.TestSupport;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;

namespace Ballastlane.Auth.Tests.Api;

public sealed class ProgramTests
{
    [Fact]
    public async Task Auth_flow_issues_a_valid_token_and_returns_the_authenticated_account()
    {
        using var auth = new AuthFactory();
        var authClient = auth.CreateClient();

        var registration = await authClient.PostAsJsonAsync("/api/auth/register", new { email = " Person@Example.com ", password = "correct horse battery" });
        Assert.Equal(HttpStatusCode.Created, registration.StatusCode);
        using var registered = JsonDocument.Parse(await registration.Content.ReadAsStringAsync());
        Assert.Equal("person@example.com", registered.RootElement.GetProperty("email").GetString());
        Assert.DoesNotContain("correct horse battery", await registration.Content.ReadAsStringAsync());
        Assert.DoesNotContain("PasswordHash", await registration.Content.ReadAsStringAsync());

        var duplicate = await authClient.PostAsJsonAsync("/api/auth/register", new { email = "person@example.com", password = "correct horse battery" });
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        var login = await authClient.PostAsJsonAsync("/api/auth/login", new { email = "PERSON@example.com", password = "correct horse battery" });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        using var loginBody = JsonDocument.Parse(await login.Content.ReadAsStringAsync());
        var token = loginBody.RootElement.GetProperty("accessToken").GetString()!;
        Assert.Equal("Bearer", loginBody.RootElement.GetProperty("tokenType").GetString());
        Assert.Equal(3600, loginBody.RootElement.GetProperty("expiresIn").GetInt32());
        var decoded = new JwtSecurityTokenHandler().ReadJwtToken(token);
        Assert.Equal("HS256", decoded.Header.Alg);
        Assert.Equal("test-issuer", decoded.Issuer);
        Assert.Equal("test-audience", Assert.Single(decoded.Audiences));
        Assert.Equal(registered.RootElement.GetProperty("id").GetString(), decoded.Claims.Single(claim => claim.Type == "sub").Value);
        Assert.Equal("person@example.com", decoded.Claims.Single(claim => claim.Type == "email").Value);
        Assert.Contains(decoded.Claims, claim => claim.Type == "iat");
        Assert.Equal(3600, (decoded.ValidTo - decoded.IssuedAt).TotalSeconds);

        await using (var connection = new SqliteConnection($"Data Source={auth.DatabasePath};Pooling=False"))
        {
            await connection.OpenAsync();
            var command = connection.CreateCommand();
            command.CommandText = "SELECT PasswordHash FROM Users WHERE Email = 'person@example.com'";
            var storedHash = (string)(await command.ExecuteScalarAsync())!;
            Assert.NotEqual("correct horse battery", storedHash);
            Assert.True(new PlatformPasswordService().Verify(new User(Guid.NewGuid(), "person@example.com", storedHash, DateTimeOffset.UtcNow), "correct horse battery"));
        }

        var me = await authClient.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, me.StatusCode);
        authClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        me = await authClient.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);

        using var meBody = JsonDocument.Parse(await me.Content.ReadAsStringAsync());
        Assert.Equal(registered.RootElement.GetProperty("id").GetString(), meBody.RootElement.GetProperty("id").GetString());
        Assert.Equal("person@example.com", meBody.RootElement.GetProperty("email").GetString());

        var otherRegistration = await authClient.PostAsJsonAsync("/api/auth/register", new { email = "other@example.com", password = "another long password" });
        Assert.Equal(HttpStatusCode.Created, otherRegistration.StatusCode);
        using var other = JsonDocument.Parse(await otherRegistration.Content.ReadAsStringAsync());
        var otherId = other.RootElement.GetProperty("id").GetString();
        var impersonation = await authClient.GetAsync($"/api/auth/me?userId={otherId}");
        using var impersonationBody = JsonDocument.Parse(await impersonation.Content.ReadAsStringAsync());
        Assert.Equal(meBody.RootElement.GetProperty("id").GetString(), impersonationBody.RootElement.GetProperty("id").GetString());

        var otherLogin = await authClient.PostAsJsonAsync("/api/auth/login", new { email = "other@example.com", password = "another long password" });
        Assert.Equal(HttpStatusCode.OK, otherLogin.StatusCode);
        using var otherToken = JsonDocument.Parse(await otherLogin.Content.ReadAsStringAsync());
        authClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", otherToken.RootElement.GetProperty("accessToken").GetString());
        using var otherMe = JsonDocument.Parse(await authClient.GetStringAsync("/api/auth/me"));
        Assert.Equal(otherId, otherMe.RootElement.GetProperty("id").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await authClient.GetAsync("/api/watchlist")).StatusCode);

        foreach (var invalidToken in new[]
        {
            "not-a-jwt",
            CreateToken(DateTime.UtcNow.AddMinutes(-5), "test-issuer", "test-audience", "test-signing-secret-longer-than-32-bytes"),
            CreateToken(DateTime.UtcNow, "wrong-issuer", "test-audience", "test-signing-secret-longer-than-32-bytes"),
            CreateToken(DateTime.UtcNow, "test-issuer", "wrong-audience", "test-signing-secret-longer-than-32-bytes"),
            CreateToken(DateTime.UtcNow, "test-issuer", "test-audience", "wrong-signing-secret-longer-than-32-bytes"),
            CreateToken(DateTime.UtcNow, "test-issuer", "test-audience", new string('x', 64), SecurityAlgorithms.HmacSha512)
        })
        {
            authClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", invalidToken);
            Assert.Equal(HttpStatusCode.Unauthorized, (await authClient.GetAsync("/api/auth/me")).StatusCode);
        }
    }

    [Fact]
    public void AddInfrastructure_requires_appdb_connection_string()
    {
        var emptyConfig = new ConfigurationBuilder().Build();
        Assert.Throws<InvalidOperationException>(() => new ServiceCollection().AddInfrastructure(emptyConfig));
    }

    private static string CreateToken(DateTime expiration, string issuer, string audience, string secret, string algorithm = SecurityAlgorithms.HmacSha256)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
        var token = new JwtSecurityToken(issuer, audience,
            [new Claim("sub", Guid.NewGuid().ToString()), new Claim("email", "person@example.com")],
            DateTime.UtcNow.AddMinutes(-10), expiration,
            new SigningCredentials(key, algorithm));
        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
