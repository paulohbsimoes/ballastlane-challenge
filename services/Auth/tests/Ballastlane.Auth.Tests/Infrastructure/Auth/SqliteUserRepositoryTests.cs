using Ballastlane.Auth.Domain;
using Ballastlane.Auth.Infrastructure.Auth;
using Ballastlane.Auth.Infrastructure.Persistence;

namespace Ballastlane.Auth.Tests.Infrastructure.Auth;

public sealed class SqliteUserRepositoryTests
{
    [Fact]
    public async Task Users_round_trip_across_connections_and_missing_lookups_return_null()
    {
        var path = Path.Combine(Path.GetTempPath(), $"auth-{Guid.NewGuid():N}.db");
        try
        {
            var database = new SqliteDatabase($"Data Source={path};Pooling=False");
            await database.InitializeAsync();
            var repository = new SqliteUserRepository(database);
            var user = new User(Guid.NewGuid(), "o'brien@example.com", "private-hash", DateTimeOffset.UtcNow);
            Assert.True(await repository.AddAsync(user, default));

            var reopened = new SqliteUserRepository(new SqliteDatabase($"Data Source={path};Pooling=False"));
            var byId = await reopened.FindByIdAsync(user.Id, default);
            var byEmail = await reopened.FindByEmailAsync(user.Email, default);

            foreach (var stored in new[] { byId, byEmail })
            {
                Assert.NotNull(stored);
                Assert.Equal(user.Id, stored.Id);
                Assert.Equal(user.Email, stored.Email);
                Assert.Equal(user.PasswordHash, stored.PasswordHash);
                Assert.Equal(user.CreatedAt, stored.CreatedAt);
            }
            Assert.Null(await reopened.FindByIdAsync(Guid.NewGuid(), default));
            Assert.Null(await reopened.FindByEmailAsync("missing@example.com", default));
            Assert.Null(await reopened.FindByEmailAsync("' OR 1=1 --", default));
        }
        finally { if (File.Exists(path)) File.Delete(path); }
    }

    [Fact]
    public async Task Duplicate_primary_key_is_not_misreported_as_duplicate_email()
    {
        var path = Path.Combine(Path.GetTempPath(), $"auth-{Guid.NewGuid():N}.db");
        try
        {
            var database = new SqliteDatabase($"Data Source={path};Pooling=False");
            await database.InitializeAsync();
            var repository = new SqliteUserRepository(database);
            var id = Guid.NewGuid();
            Assert.True(await repository.AddAsync(new(id, "first@example.com", "hash", DateTimeOffset.UtcNow), default));

            await Assert.ThrowsAsync<Microsoft.Data.Sqlite.SqliteException>(() =>
                repository.AddAsync(new(id, "second@example.com", "hash", DateTimeOffset.UtcNow), default));
            Assert.Null(await repository.FindByEmailAsync("second@example.com", default));
            Assert.Equal("first@example.com", (await repository.FindByIdAsync(id, default))!.Email);
        }
        finally { if (File.Exists(path)) File.Delete(path); }
    }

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
