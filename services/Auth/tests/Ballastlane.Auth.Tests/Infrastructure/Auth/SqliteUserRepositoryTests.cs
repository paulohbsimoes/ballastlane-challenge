using Ballastlane.Auth.Domain;
using Ballastlane.Auth.Infrastructure.Auth;
using Ballastlane.Auth.Infrastructure.Persistence;

namespace Ballastlane.Auth.Tests.Infrastructure.Auth;

public sealed class SqliteUserRepositoryTests
{
    [Fact]
    public async Task SQLite_schema_is_idempotent_and_duplicate_emails_are_rejected()
    {
        var path = Path.Combine(Path.GetTempPath(), $"auth-{Guid.NewGuid():N}.db");
        try
        {
            var database = new SqliteDatabase($"Data Source={path};Pooling=False");
            await database.InitializeAsync();
            await database.InitializeAsync();
            await using (var connection = await database.OpenAsync(default))
            {
                using var command = connection.CreateCommand();
                command.CommandText = "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name";
                await using var reader = await command.ExecuteReaderAsync();
                var tables = new List<string>();
                while (await reader.ReadAsync()) tables.Add(reader.GetString(0));
                Assert.Equal(new[] { "Users" }, tables);
            }
            var repository = new SqliteUserRepository(database);
            var first = new User(Guid.NewGuid(), "same@example.com", "hash1", DateTimeOffset.UtcNow);
            var second = new User(Guid.NewGuid(), "same@example.com", "hash2", DateTimeOffset.UtcNow);
            var results = await Task.WhenAll(repository.AddAsync(first, default), repository.AddAsync(second, default));
            Assert.Single(results, x => x);
            Assert.Single(results, x => !x);
            var stored = await repository.FindByEmailAsync("same@example.com", default);
            Assert.NotNull(stored);
            Assert.StartsWith("hash", stored.PasswordHash);
        }
        finally { if (File.Exists(path)) File.Delete(path); }
    }
}
