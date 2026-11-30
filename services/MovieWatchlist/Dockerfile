FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Domain/Ballastlane.MovieWatchlist.Domain.csproj services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Domain/
COPY services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Application/Ballastlane.MovieWatchlist.Application.csproj services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Application/
COPY services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Infrastructure/Ballastlane.MovieWatchlist.Infrastructure.csproj services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Infrastructure/
COPY services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/Ballastlane.MovieWatchlist.Api.csproj services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/

RUN dotnet restore services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/Ballastlane.MovieWatchlist.Api.csproj

COPY services/MovieWatchlist/src/ services/MovieWatchlist/src/
RUN dotnet publish services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/Ballastlane.MovieWatchlist.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

RUN mkdir -p /data && chown -R app:app /data
COPY --from=build /app/publish ./

USER app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080

ENTRYPOINT ["dotnet", "Ballastlane.MovieWatchlist.Api.dll"]
