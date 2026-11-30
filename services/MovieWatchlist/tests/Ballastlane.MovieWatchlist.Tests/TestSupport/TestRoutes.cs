using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;

namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal sealed class TestRoutes : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.UseRouting();
        next(app);
        app.UseEndpoints(endpoints =>
        {
            endpoints.MapGet("/test/protected", (HttpContext context) => Results.Ok(context.User.FindFirst("sub")!.Value));
            endpoints.MapGet("/test/failure", () => { throw new InvalidOperationException("private-exception-sentinel"); });
            endpoints.MapPost("/test/json", (Dictionary<string, string> body) => Results.Ok(body));
        });
    };
}
