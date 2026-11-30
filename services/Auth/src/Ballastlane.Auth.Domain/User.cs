namespace Ballastlane.Auth.Domain;

public sealed class User(Guid id, string email, string passwordHash, DateTimeOffset createdAt)
{
    public Guid Id { get; } = id != Guid.Empty ? id : throw new ArgumentException("User ID is required.", nameof(id));
    public string Email { get; } = !string.IsNullOrWhiteSpace(email) ? email : throw new ArgumentException("Email is required.", nameof(email));
    public string PasswordHash { get; } = !string.IsNullOrWhiteSpace(passwordHash) ? passwordHash : throw new ArgumentException("Password hash is required.", nameof(passwordHash));
    public DateTimeOffset CreatedAt { get; } = createdAt;
}
