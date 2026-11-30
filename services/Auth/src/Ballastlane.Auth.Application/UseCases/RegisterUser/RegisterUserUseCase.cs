using Ballastlane.Auth.Application.Common;
using Ballastlane.Auth.Application.Ports.Auth;
using Ballastlane.Auth.Domain;

namespace Ballastlane.Auth.Application.UseCases.RegisterUser;

public sealed class RegisterUserUseCase(IUserRepository users, IPasswordService passwords)
{
    public async Task<Result> ExecuteAsync(Request request, CancellationToken cancellationToken)
    {
        var email = EmailAddress.Normalize(request.Email);
        if (email is null) return new(null, false, "A valid email address is required.");
        if (request.Password is not { Length: >= 12 and <= 128 }) return new(null, false, "Password must contain 12 to 128 characters.");

        var persisted = new User(Guid.NewGuid(), email, passwords.Hash(email, request.Password), DateTimeOffset.UtcNow);
        if (!await users.AddAsync(persisted, cancellationToken)) return new(null, true, null);
        return new(new(persisted.Id, persisted.Email), false, null);
    }
}
