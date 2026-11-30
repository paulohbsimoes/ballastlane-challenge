using Ballastlane.Auth.Application.Ports.Auth;
using Ballastlane.Auth.Domain;

namespace Ballastlane.Auth.Tests.TestSupport;

internal sealed class MemoryUsers : IUserRepository
{
    public List<User> Items { get; } = [];
    public Task<User?> FindByEmailAsync(string email, CancellationToken cancellationToken) => Task.FromResult(Items.SingleOrDefault(x => x.Email == email));
    public Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken) => Task.FromResult(Items.SingleOrDefault(x => x.Id == id));

    public Task<bool> AddAsync(User user, CancellationToken cancellationToken)
    {
        if (Items.Any(x => x.Email == user.Email)) return Task.FromResult(false);
        Items.Add(user);
        return Task.FromResult(true);
    }
}
