using Ballastlane.Auth.Application.Common;
using Ballastlane.Auth.Application.Ports.Auth;

namespace Ballastlane.Auth.Application.UseCases.Login;

public sealed class LoginUseCase(IUserRepository users, IPasswordService passwords, IAccessTokenIssuer tokens)
{
    public async Task<Result> ExecuteAsync(Request request, CancellationToken cancellationToken)
    {
        var email = EmailAddress.Normalize(request.Email);
        if (email is null || string.IsNullOrEmpty(request.Password)) return new(null, 0, "Email and password are required and the email must be valid.", true);
        var user = await users.FindByEmailAsync(email, cancellationToken);
        var passwordMatches = passwords.Verify(user, request.Password);
        if (user is null || !passwordMatches) return new(null, 0, "Email or password is invalid.");
        var token = tokens.Issue(user);
        return new(token.Value, token.ExpiresIn, null);
    }
}
