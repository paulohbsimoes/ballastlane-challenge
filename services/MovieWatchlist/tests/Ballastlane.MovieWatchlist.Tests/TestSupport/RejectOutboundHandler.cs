namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal sealed class RejectOutboundHandler : HttpMessageHandler
{
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
        throw new InvalidOperationException("Watchlist operations must not call a provider.");
}
