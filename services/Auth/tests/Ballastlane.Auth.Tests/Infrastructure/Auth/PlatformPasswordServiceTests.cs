using Ballastlane.Auth.Domain;
using Ballastlane.Auth.Infrastructure.Auth;

namespace Ballastlane.Auth.Tests.Infrastructure.Auth;

public sealed class PlatformPasswordServiceTests
{
    [Fact]
    public void Unknown_user_never_authenticates() =>
        Assert.False(new PlatformPasswordService().Verify(null, "correct horse battery"));

    [Fact]
    public void Repeated_passwords_receive_distinct_salted_hashes()
    {
        var service = new PlatformPasswordService();
        var first = service.Hash("person@example.com", "correct horse battery");
        var second = service.Hash("person@example.com", "correct horse battery");

        Assert.NotEqual(first, second);
        Assert.True(service.Verify(new User(Guid.NewGuid(), "person@example.com", second, DateTimeOffset.UtcNow), "correct horse battery"));
    }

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
