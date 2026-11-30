using Ballastlane.Auth.Domain;

namespace Ballastlane.Auth.Application.Ports.Auth;

public interface IPasswordService
{
    string Hash(string canonicalEmail, string password);
    bool Verify(User? user, string password);
}
