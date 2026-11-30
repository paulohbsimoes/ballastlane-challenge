using Ballastlane.Auth.Infrastructure.Persistence;

namespace Ballastlane.Auth.Tests.Infrastructure.Persistence;

public sealed class SqliteDatabaseTests
{
    [Fact]
    public async Task Reinitialization_preserves_users_and_unrelated_tables()
    {
        var path = Path.Combine(Path.GetTempPath(), $"auth-{Guid.NewGuid():N}.db");
        try
        {
            var database = new SqliteDatabase($"Data Source={path};Pooling=False");
            await database.InitializeAsync();
            await using (var connection = await database.OpenAsync(default))
            {
                using var command = connection.CreateCommand();
                command.CommandText = """
                    INSERT INTO Users VALUES ('id', 'person@example.com', 'hash', '2026-01-01');
                    CREATE TABLE ExistingData (Value TEXT);
                    INSERT INTO ExistingData VALUES ('preserve me');
                    """;
                await command.ExecuteNonQueryAsync();
            }

            await database.InitializeAsync();

            await using var reopened = await database.OpenAsync(default);
            using var query = reopened.CreateCommand();
            query.CommandText = "SELECT Email FROM Users";
            Assert.Equal("person@example.com", await query.ExecuteScalarAsync());
            query.CommandText = "SELECT Value FROM ExistingData";
            Assert.Equal("preserve me", await query.ExecuteScalarAsync());
        }
        finally { if (File.Exists(path)) File.Delete(path); }
    }
}
