using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;

namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal sealed class CapturingLoggerProvider : ILoggerProvider
{
    public ConcurrentQueue<string> Entries { get; } = new();

    public ILogger CreateLogger(string categoryName) => new CapturingLogger(Entries, categoryName);

    public void Dispose() { }
}
