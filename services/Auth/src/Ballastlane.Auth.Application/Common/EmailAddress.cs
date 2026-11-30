using System.Net.Mail;

namespace Ballastlane.Auth.Application.Common;

internal static class EmailAddress
{
    public static string? Normalize(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var normalized = value.Trim().ToLowerInvariant();
        if (normalized.Length > 254) return null;
        try
        {
            var parsed = new MailAddress(normalized);
            return parsed.Address == normalized ? normalized : null;
        }
        catch (FormatException)
        {
            return null;
        }
    }
}
