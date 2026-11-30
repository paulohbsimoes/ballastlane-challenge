using Ballastlane.Auth.Application.UseCases.GetCurrentUser;
using Ballastlane.Auth.Tests.TestSupport;

namespace Ballastlane.Auth.Tests.Application.UseCases.GetCurrentUser;

public sealed class GetCurrentUserUseCaseTests
{
    [Fact]
    public async Task Returns_only_the_requested_users_public_details()
    {
        var users = new MemoryUsers();
        users.Items.Add(new(Guid.NewGuid(), "other@example.com", "other-hash", DateTimeOffset.UtcNow));
        var id = Guid.NewGuid();
        users.Items.Add(new(id, "person@example.com", "private-hash", DateTimeOffset.UtcNow));
        using var cancellation = new CancellationTokenSource();

        var result = await new GetCurrentUserUseCase(users).ExecuteAsync(id, cancellation.Token);

        Assert.Equal(new UserResponse(id, "person@example.com"), result);
        Assert.Equal(cancellation.Token, users.LastToken);
    }

    [Fact]
    public async Task Missing_user_returns_null()
    {
        var users = new MemoryUsers();
        users.Items.Add(new(Guid.NewGuid(), "other@example.com", "hash", DateTimeOffset.UtcNow));

        Assert.Null(await new GetCurrentUserUseCase(users).ExecuteAsync(Guid.NewGuid(), default));
    }

    [Fact]
    public async Task Repository_failure_is_not_reported_as_a_missing_user()
    {
        var failure = new InvalidOperationException("Storage unavailable");
        var users = new MemoryUsers { Failure = failure };

        Assert.Same(failure, await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new GetCurrentUserUseCase(users).ExecuteAsync(Guid.NewGuid(), default)));
    }

    [Fact]
    public async Task Cancellation_is_forwarded_to_repository()
    {
        using var cancellation = new CancellationTokenSource();
        cancellation.Cancel();

        await Assert.ThrowsAsync<OperationCanceledException>(() =>
            new GetCurrentUserUseCase(new MemoryUsers()).ExecuteAsync(Guid.NewGuid(), cancellation.Token));
    }
}
