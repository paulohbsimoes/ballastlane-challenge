using Ballastlane.Auth.Application.UseCases.Login;
using Ballastlane.Auth.Domain;
using Ballastlane.Auth.Tests.TestSupport;

namespace Ballastlane.Auth.Tests.Application.UseCases.Login;

public sealed class LoginUseCaseTests
{
    [Fact]
    public async Task Normalizes_email_and_returns_token_for_verified_user()
    {
        var users = new MemoryUsers();
        var passwords = new FakePasswords();
        var user = new User(Guid.NewGuid(), "person@example.com",
            passwords.Hash("person@example.com", "correct password"), DateTimeOffset.UtcNow);
        users.Items.Add(user);
        var tokens = new RecordingTokenIssuer();
        using var cancellation = new CancellationTokenSource();

        var result = await new LoginUseCase(users, passwords, tokens)
            .ExecuteAsync(new(" Person@Example.COM ", "correct password"), cancellation.Token);

        Assert.True(result.Succeeded);
        Assert.False(result.InvalidInput);
        Assert.Null(result.Error);
        Assert.Same(user, tokens.IssuedFor);
        Assert.Equal(tokens.Token.Value, result.AccessToken);
        Assert.Equal(tokens.Token.ExpiresIn, result.ExpiresIn);
        Assert.Equal(cancellation.Token, users.LastToken);
    }

    [Theory]
    [InlineData(null, "password")]
    [InlineData("", "password")]
    [InlineData("  ", "password")]
    [InlineData("bad", "password")]
    [InlineData("Person <person@example.com>", "password")]
    [InlineData("person@example.com", null)]
    [InlineData("person@example.com", "")]
    public async Task Invalid_input_does_not_query_users_or_issue_tokens(string? email, string? password)
    {
        var users = new MemoryUsers();
        var tokens = new RecordingTokenIssuer();

        var result = await new LoginUseCase(users, new FakePasswords(), tokens)
            .ExecuteAsync(new(email, password), default);

        Assert.False(result.Succeeded);
        Assert.True(result.InvalidInput);
        Assert.NotNull(result.Error);
        Assert.Null(users.LastToken);
        Assert.Null(tokens.IssuedFor);
        Assert.Equal(0, result.ExpiresIn);
    }

    [Theory]
    [InlineData("unknown@example.com", "correct password")]
    [InlineData("person@example.com", "wrong password")]
    public async Task Invalid_credentials_do_not_issue_tokens(string email, string password)
    {
        var users = new MemoryUsers();
        var passwords = new FakePasswords();
        users.Items.Add(new(Guid.NewGuid(), "person@example.com",
            passwords.Hash("person@example.com", "correct password"), DateTimeOffset.UtcNow));
        var tokens = new RecordingTokenIssuer();

        var result = await new LoginUseCase(users, passwords, tokens)
            .ExecuteAsync(new(email, password), default);

        Assert.False(result.Succeeded);
        Assert.False(result.InvalidInput);
        Assert.Equal("Email or password is invalid.", result.Error);
        Assert.Null(result.AccessToken);
        Assert.Equal(0, result.ExpiresIn);
        Assert.Null(tokens.IssuedFor);
    }

    [Fact]
    public async Task Repository_failure_propagates_without_issuing_a_token()
    {
        var failure = new InvalidOperationException("Storage unavailable");
        var users = new MemoryUsers { Failure = failure };
        var tokens = new RecordingTokenIssuer();

        var actual = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new LoginUseCase(users, new FakePasswords(), tokens)
                .ExecuteAsync(new("person@example.com", "password"), default));

        Assert.Same(failure, actual);
        Assert.Null(tokens.IssuedFor);
    }
}
