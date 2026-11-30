using Ballastlane.Auth.Api.Cors;
using Ballastlane.Auth.Application.UseCases.GetCurrentUser;
using Ballastlane.Auth.Application.UseCases.Login;
using Ballastlane.Auth.Application.UseCases.RegisterUser;
using Ballastlane.Auth.Api.UseCases.GetCurrentUser;
using Ballastlane.Auth.Api.UseCases.Login;
using Ballastlane.Auth.Api.UseCases.RegisterUser;
using Ballastlane.Auth.Infrastructure;
using Ballastlane.Auth.Infrastructure.Auth;
using Ballastlane.Auth.Infrastructure.Persistence;

namespace Ballastlane.Auth.Api;

public partial class Program
{
    public static async Task Main(string[] args)
    {
        var builder = WebApplication.CreateBuilder(args);
        var jwtSettings = new JwtSettings(builder.Configuration);
        var corsSettings = builder.Services.AddConfiguredCors(builder.Configuration);
        builder.Services.AddInfrastructure(builder.Configuration);
        builder.Services.AddSingleton(jwtSettings);
        builder.Services.AddRegisterUserUseCase();
        builder.Services.AddLoginUseCase();
        builder.Services.AddGetCurrentUserUseCase();
        builder.Services.AddJwtBearerValidation(jwtSettings);
        builder.Services.AddProblemDetails();

        var app = builder.Build();
        await app.Services.GetRequiredService<SqliteDatabase>().InitializeAsync();
        app.UseExceptionHandler();
        app.UseConfiguredCors(corsSettings);
        app.UseAuthentication();
        app.UseAuthorization();

        var auth = app.MapGroup("/api/auth");
        auth.MapRegisterUserEndpoint();
        auth.MapLoginEndpoint();
        auth.MapGetCurrentUserEndpoint();

        await app.RunAsync();
    }
}
