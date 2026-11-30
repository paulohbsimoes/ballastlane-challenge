using Ballastlane.Auth.Application.Ports.Auth;

namespace Ballastlane.Auth.Application.UseCases.GetCurrentUser;

public sealed class GetCurrentUserUseCase(IUserRepository users)
{
    public async Task<UserResponse?> ExecuteAsync(Guid id, CancellationToken cancellationToken)
    {
        var user = await users.FindByIdAsync(id, cancellationToken);
        return user is null ? null : new(user.Id, user.Email);
    }
}
