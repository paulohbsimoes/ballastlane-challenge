[CmdletBinding()]
param(
    [string]$AuthUrl = "http://localhost:5101",
    [string]$WatchlistUrl = "http://localhost:5269",
    [string]$DemoEmail = "demo@ballastlane.local",
    [string]$DemoPassword = "DemoPassphrase123!"
)

$ErrorActionPreference = "Stop"

$authBase = $AuthUrl.TrimEnd("/")
$watchlistBase = $WatchlistUrl.TrimEnd("/")

Write-Host "Seeding demo data against AuthApi ($authBase) and MovieWatchlistApi ($watchlistBase)..."

# 1. Register demo account (idempotent: 201 Created or 409 Conflict are both expected)
$registerPayload = @{
    email = $DemoEmail
    password = $DemoPassword
} | ConvertTo-Json -Compress

try {
    Invoke-RestMethod -Method Post -Uri "$authBase/api/auth/register" -ContentType "application/json" -Body $registerPayload | Out-Null
    Write-Host "Created demo account: $DemoEmail"
}
catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    if ($statusCode -eq 409) {
        Write-Host "Demo account already exists: $DemoEmail"
    }
    else {
        throw
    }
}

# 2. Sign in to obtain a short-lived JWT (never printed)
$loginResponse = Invoke-RestMethod -Method Post -Uri "$authBase/api/auth/login" -ContentType "application/json" -Body $registerPayload
$headers = @{
    Authorization = "Bearer $($loginResponse.accessToken)"
}

# 3. Read current watchlist entries to make seeding idempotent (compatible with Windows PowerShell 5.1 and PowerShell 7+)
$rawEntries = Invoke-RestMethod -Method Get -Uri "$watchlistBase/api/watchlist" -Headers $headers
$existingEntries = if ($null -eq $rawEntries) {
    @()
}
else {
    @($rawEntries | ForEach-Object { $_ })
}

$seedMovies = @(
    @{ title = "The Matrix"; imdbId = "tt0133093"; year = 1999; director = "Lana Wachowski, Lilly Wachowski"; status = "watched" },
    @{ title = "Inception"; imdbId = "tt1375666"; year = 2010; director = "Christopher Nolan"; status = "watched" },
    @{ title = "Interstellar"; imdbId = "tt0816692"; year = 2014; director = "Christopher Nolan"; status = "planned" },
    @{ title = "Arrival"; imdbId = $null; year = 2016; director = "Denis Villeneuve"; status = "planned" },
    @{ title = "Spirited Away"; imdbId = $null; year = 2001; director = "Hayao Miyazaki"; status = "watched" }
)

$createdCount = 0
$updatedCount = 0

foreach ($movie in $seedMovies) {
    $match = if ($null -ne $movie.imdbId) {
        $existingEntries | Where-Object { $_.imdbId -eq $movie.imdbId } | Select-Object -First 1
    }
    else {
        $existingEntries | Where-Object { $null -eq $_.imdbId -and $_.title -eq $movie.title } | Select-Object -First 1
    }

    if ($null -eq $match) {
        $payload = @{ title = $movie.title }
        if ($null -ne $movie.imdbId) { $payload.imdbId = $movie.imdbId }
        if ($null -ne $movie.year) { $payload.year = $movie.year }
        if ($null -ne $movie.director) { $payload.director = $movie.director }
        $addBody = $payload | ConvertTo-Json -Compress

        $match = Invoke-RestMethod -Method Post -Uri "$watchlistBase/api/watchlist" -Headers $headers -ContentType "application/json" -Body $addBody
        $createdCount++
    }

    if ($match.status -ne $movie.status) {
        $updateBody = @{
            title = $match.title
            status = $movie.status
            year = $match.year
            director = $match.director
            posterUrl = $match.posterUrl
        } | ConvertTo-Json -Compress

        Invoke-RestMethod -Method Put -Uri "$watchlistBase/api/watchlist/$($match.id)" -Headers $headers -ContentType "application/json" -Body $updateBody | Out-Null
        $updatedCount++
    }
}

Write-Host ""
Write-Host "Demo seed complete."
Write-Host "  Movies created : $createdCount"
Write-Host "  Statuses synced: $updatedCount"
Write-Host "  Demo email     : $DemoEmail"
Write-Host "  Demo password  : $DemoPassword"
