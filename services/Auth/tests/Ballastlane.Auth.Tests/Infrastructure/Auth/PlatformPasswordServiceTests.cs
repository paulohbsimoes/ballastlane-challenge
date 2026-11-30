using Ballastlane.Auth.Domain;
using Ballastlane.Auth.Infrastructure.Auth;

namespace Ballastlane.Auth.Tests.Infrastructure.Auth;

public sealed class PlatformPasswordServiceTests
{
    [Fact]
    public void Password_hasher_stores_a_one_way_hash_and_rejects_bad_hashes()
    {
        var service = new PlatformPasswordService();
        var hash = service.Hash("person@example.com", "correct horse battery");
        var user = new User(Guid.NewGuid(), "person@example.com", hash, DateTimeOffset.UtcNow);
        Assert.NotEqual("correct horse battery", hash);
        Assert.True(service.Verify(user, "correct horse battery"));
        Assert.False(service.Verify(user, "wrong password"));
        Assert.False(service.Verify(new User(Guid.NewGuid(), user.Email, "not-a-password-hash", DateTimeOffset.UtcNow), "password"));
    }
}
