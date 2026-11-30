using Ballastlane.Auth.Application.Ports.Auth;
using Ballastlane.Auth.Domain;
using Microsoft.AspNetCore.Identity;

namespace Ballastlane.Auth.Infrastructure.Auth;

public sealed class PlatformPasswordService : IPasswordService
{
    private readonly PasswordHasher<string> hasher = new();
    private static readonly PasswordHasher<string> DummyHasher = new();
    private static readonly string DummyHash = DummyHasher.HashPassword("unknown-account", Guid.NewGuid().ToString());

    public string Hash(string canonicalEmail, string password) => hasher.HashPassword(canonicalEmail, password);

    public bool Verify(User? user, string password)
    {
        var encodedHash = user?.PasswordHash ?? DummyHash;
        var identity = user?.Email ?? "unknown-account";
        try
        {
            var verified = hasher.VerifyHashedPassword(identity, encodedHash, password) != PasswordVerificationResult.Failed;
            return user is not null && verified;
        }
        catch (FormatException)
        {
            return false;
        }
        catch (ArgumentException)
        {
            return false;
        }
    }
}
