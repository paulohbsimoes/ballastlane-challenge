using Ballastlane.Auth.Domain;

namespace Ballastlane.Auth.Application.Ports.Auth;

public interface IAccessTokenIssuer
{
    IssuedAccessToken Issue(User user);
}
