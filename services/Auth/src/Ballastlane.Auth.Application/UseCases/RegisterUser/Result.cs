namespace Ballastlane.Auth.Application.UseCases.RegisterUser;

public sealed record Result(UserResponse? User, bool Duplicate, string? Error)
{
    public bool Succeeded => User is not null;
}
