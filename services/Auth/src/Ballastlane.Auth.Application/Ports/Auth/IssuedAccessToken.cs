namespace Ballastlane.Auth.Application.Ports.Auth;

public sealed record IssuedAccessToken(string Value, int ExpiresIn);
