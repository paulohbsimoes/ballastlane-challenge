using Ballastlane.Auth.Application.Ports.Auth;
using Ballastlane.Auth.Domain;
using Ballastlane.Auth.Infrastructure.Persistence;
using Microsoft.Data.Sqlite;

namespace Ballastlane.Auth.Infrastructure.Auth;

public sealed class SqliteUserRepository(SqliteDatabase database) : IUserRepository
{
    public async Task<User?> FindByEmailAsync(string email, CancellationToken cancellationToken)
    {
        await using var connection = await database.OpenAsync(cancellationToken);
        var command = connection.CreateCommand();
        command.CommandText = "SELECT Id, Email, PasswordHash, CreatedAt FROM Users WHERE Email = $email";
        command.Parameters.AddWithValue("$email", email);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken) ? Read(reader) : null;
    }

    public async Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        await using var connection = await database.OpenAsync(cancellationToken);
        var command = connection.CreateCommand();
        command.CommandText = "SELECT Id, Email, PasswordHash, CreatedAt FROM Users WHERE Id = $id";
        command.Parameters.AddWithValue("$id", id.ToString());
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken) ? Read(reader) : null;
    }

    public async Task<bool> AddAsync(User user, CancellationToken cancellationToken)
    {
        await using var connection = await database.OpenAsync(cancellationToken);
        var command = connection.CreateCommand();
        command.CommandText = "INSERT INTO Users (Id, Email, PasswordHash, CreatedAt) VALUES ($id, $email, $hash, $createdAt)";
        command.Parameters.AddWithValue("$id", user.Id.ToString());
        command.Parameters.AddWithValue("$email", user.Email);
        command.Parameters.AddWithValue("$hash", user.PasswordHash);
        command.Parameters.AddWithValue("$createdAt", user.CreatedAt.ToString("O"));
        try
        {
            await command.ExecuteNonQueryAsync(cancellationToken);
            return true;
        }
        catch (SqliteException exception) when (
            exception.SqliteExtendedErrorCode == 2067 ||
            exception.SqliteErrorCode == 19 && exception.Message.Contains("Users.Email", StringComparison.Ordinal))
        {
            return false;
        }
    }

    private static User Read(SqliteDataReader reader) => new(
        Guid.Parse(reader.GetString(0)), reader.GetString(1), reader.GetString(2), DateTimeOffset.Parse(reader.GetString(3)));
}
