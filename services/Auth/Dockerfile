FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY services/Auth/src/Ballastlane.Auth.Domain/Ballastlane.Auth.Domain.csproj services/Auth/src/Ballastlane.Auth.Domain/
COPY services/Auth/src/Ballastlane.Auth.Application/Ballastlane.Auth.Application.csproj services/Auth/src/Ballastlane.Auth.Application/
COPY services/Auth/src/Ballastlane.Auth.Infrastructure/Ballastlane.Auth.Infrastructure.csproj services/Auth/src/Ballastlane.Auth.Infrastructure/
COPY services/Auth/src/Ballastlane.Auth.Api/Ballastlane.Auth.Api.csproj services/Auth/src/Ballastlane.Auth.Api/

RUN dotnet restore services/Auth/src/Ballastlane.Auth.Api/Ballastlane.Auth.Api.csproj

COPY services/Auth/src/ services/Auth/src/
RUN dotnet publish services/Auth/src/Ballastlane.Auth.Api/Ballastlane.Auth.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

RUN mkdir -p /data && chown -R app:app /data
COPY --from=build /app/publish ./

USER app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080

ENTRYPOINT ["dotnet", "Ballastlane.Auth.Api.dll"]
