using Ballastlane.Auth.Application.Ports.Auth;
using Ballastlane.Auth.Domain;

namespace Ballastlane.Auth.Tests.TestSupport;

internal sealed class RecordingTokenIssuer : IAccessTokenIssuer
{
    public User? IssuedFor { get; private set; }
    public IssuedAccessToken Token { get; } = new("test-token", 900);

    public IssuedAccessToken Issue(User user)
    {
        IssuedFor = user;
        return Token;
    }
}
