using Ballastlane.Auth.Domain;

namespace Ballastlane.Auth.Tests.Domain;

public sealed class UserTests
{
    [Fact]
    public void User_rejects_empty_id_and_required_values()
    {
        Assert.Throws<ArgumentException>(() => new User(Guid.Empty, "a@b.com", "hash", DateTimeOffset.UtcNow));
        Assert.Throws<ArgumentException>(() => new User(Guid.NewGuid(), "", "hash", DateTimeOffset.UtcNow));
        Assert.Throws<ArgumentException>(() => new User(Guid.NewGuid(), "a@b.com", "", DateTimeOffset.UtcNow));
    }
}
