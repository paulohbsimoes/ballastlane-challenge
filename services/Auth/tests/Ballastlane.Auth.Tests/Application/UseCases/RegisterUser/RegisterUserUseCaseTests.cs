using Ballastlane.Auth.Application.UseCases.RegisterUser;
using Ballastlane.Auth.Tests.TestSupport;

namespace Ballastlane.Auth.Tests.Application.UseCases.RegisterUser;

public sealed class RegisterUserUseCaseTests
{
    [Theory]
    [InlineData(null, "password-1234")]
    [InlineData("", "password-1234")]
    [InlineData("  ", "password-1234")]
    [InlineData("Person <person@example.com>", "password-1234")]
    [InlineData("person@example.com", null)]
    [InlineData("bad", "password-1234")]
    [InlineData("person@example.com", "12345678901")]
    [InlineData("person@example.com", "short")]
    [InlineData("person@example.com", "a password far longer than one hundred twenty eight characters xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")]
    public async Task Registration_validation_is_enforced(string? email, string? password)
    {
        var repository = new MemoryUsers();
        var result = await new RegisterUserUseCase(repository, new FakePasswords())
            .ExecuteAsync(new(email, password), CancellationToken.None);
        Assert.False(result.Succeeded);
        Assert.False(result.Duplicate);
        Assert.NotNull(result.Error);
        Assert.Null(repository.LastToken);
        Assert.Empty(repository.Items);
    }

    [Theory]
    [InlineData(12)]
    [InlineData(128)]
    public async Task Password_length_boundaries_are_accepted(int length)
    {
        var repository = new MemoryUsers();
        var result = await new RegisterUserUseCase(repository, new FakePasswords())
            .ExecuteAsync(new(" person@example.com ", new string('x', length)), CancellationToken.None);
        Assert.True(result.Succeeded);
        Assert.Equal("person@example.com", result.User!.Email);
    }

    [Fact]
    public async Task Successful_registration_persists_normalized_email_hash_and_identity()
    {
        var users = new MemoryUsers();
        var passwords = new FakePasswords();
        using var cancellation = new CancellationTokenSource();
        var before = DateTimeOffset.UtcNow;

        var result = await new RegisterUserUseCase(users, passwords)
            .ExecuteAsync(new(" Person@Example.COM ", "correct password"), cancellation.Token);

        var stored = Assert.Single(users.Items);
        Assert.True(result.Succeeded);
        Assert.False(result.Duplicate);
        Assert.Null(result.Error);
        Assert.NotEqual(Guid.Empty, stored.Id);
        Assert.Equal(stored.Id, result.User!.Id);
        Assert.Equal("person@example.com", stored.Email);
        Assert.Equal(stored.Email, result.User.Email);
        Assert.Equal(passwords.Hash(stored.Email, "correct password"), stored.PasswordHash);
        Assert.InRange(stored.CreatedAt, before, DateTimeOffset.UtcNow);
        Assert.Equal(cancellation.Token, users.LastToken);
    }

    [Fact]
    public async Task Duplicate_normalized_email_preserves_existing_user()
    {
        var users = new MemoryUsers();
        var useCase = new RegisterUserUseCase(users, new FakePasswords());
        await useCase.ExecuteAsync(new("person@example.com", "original password"), default);
        var original = Assert.Single(users.Items);

        var result = await useCase.ExecuteAsync(new(" PERSON@EXAMPLE.COM ", "different password"), default);

        Assert.False(result.Succeeded);
        Assert.True(result.Duplicate);
        Assert.Null(result.User);
        Assert.Same(original, Assert.Single(users.Items));
    }

    [Fact]
    public async Task Overlong_email_is_rejected_before_persistence()
    {
        var users = new MemoryUsers();
        var email = new string('a', 243) + "@example.com";

        var result = await new RegisterUserUseCase(users, new FakePasswords())
            .ExecuteAsync(new(email, "correct password"), default);

        Assert.False(result.Succeeded);
        Assert.Null(users.LastToken);
        Assert.Empty(users.Items);
    }

    [Fact]
    public async Task Storage_failure_does_not_return_a_successful_registration()
    {
        var failure = new InvalidOperationException("Storage unavailable");
        var users = new MemoryUsers { Failure = failure };

        Assert.Same(failure, await Assert.ThrowsAsync<InvalidOperationException>(() =>
            new RegisterUserUseCase(users, new FakePasswords())
                .ExecuteAsync(new("person@example.com", "correct password"), default)));
        Assert.Empty(users.Items);
    }
}
