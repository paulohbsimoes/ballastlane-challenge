using Ballastlane.Auth.Application.Ports.Auth;
using Ballastlane.Auth.Domain;

namespace Ballastlane.Auth.Tests.TestSupport;

internal sealed class FakePasswords : IPasswordService
{
    public string Hash(string canonicalEmail, string password) => $"hash:{canonicalEmail}:{password}";
    public bool Verify(User? user, string password) => user is not null && user.PasswordHash == Hash(user.Email, password);
}
