namespace Ballastlane.Auth.Application.UseCases.Login;

public sealed record Result(string? AccessToken, int ExpiresIn, string? Error, bool InvalidInput = false)
{
    public bool Succeeded => AccessToken is not null;
}
