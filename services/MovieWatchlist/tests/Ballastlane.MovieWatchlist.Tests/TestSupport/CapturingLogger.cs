using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;

namespace Ballastlane.MovieWatchlist.Tests.TestSupport;

internal sealed class CapturingLogger(ConcurrentQueue<string> entries, string category) : ILogger
{
    public IDisposable BeginScope<TState>(TState state) where TState : notnull
    {
        entries.Enqueue($"[scope:{category}] {state}");
        return NullScope.Instance;
    }

    public bool IsEnabled(LogLevel logLevel) => true;

    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
        entries.Enqueue($"[{logLevel}:{category}] {formatter(state, exception)} {exception}");
}
