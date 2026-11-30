using Ballastlane.Auth.Application.UseCases.RegisterUser;
using Ballastlane.Auth.Tests.TestSupport;

namespace Ballastlane.Auth.Tests.Application.UseCases.RegisterUser;

public sealed class RegisterUserUseCaseTests
{
    [Theory]
    [InlineData("bad", "password-1234")]
    [InlineData("person@example.com", "12345678901")]
    [InlineData("person@example.com", "short")]
    [InlineData("person@example.com", "a password far longer than one hundred twenty eight characters xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx")]
    public async Task Registration_validation_is_enforced(string email, string password)
    {
        var repository = new MemoryUsers();
        var result = await new RegisterUserUseCase(repository, new FakePasswords())
            .ExecuteAsync(new(email, password), CancellationToken.None);
        Assert.False(result.Succeeded);
        Assert.False(result.Duplicate);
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
}
