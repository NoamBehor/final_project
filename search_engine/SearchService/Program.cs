using Microsoft.Extensions.FileProviders;
using SearchService;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.UseUrls("http://127.0.0.1:5050");

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin()
              .AllowAnyHeader()
              .AllowAnyMethod());
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new() { Title = "SearchService", Version = "v1" });
    c.CustomSchemaIds(type => type.FullName);
});
builder.Services.AddSingleton<HybridSearchManager>();
builder.Services.AddHostedService<RabbitMqConsumerService>();

var app = builder.Build();

app.UseCors();

var searchManager = app.Services.GetRequiredService<HybridSearchManager>();
await searchManager.InitializeFromDatabaseAsync();

Directory.CreateDirectory(searchManager.SnippetsDirectory);
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(searchManager.SnippetsDirectory),
    RequestPath = "/snippets"
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger(c =>
    {
        c.SerializeAsV2 = true;
    });
    app.UseSwaggerUI();
}

app.MapGet("/", () => Results.Redirect("/swagger")).ExcludeFromDescription();

app.MapGet("/api/transcriptions", (HybridSearchManager manager) =>
{
    return Results.Ok(manager.GetAllTranscriptions());
});

app.MapDelete("/api/transcriptions/{messageId}", async (string messageId, HybridSearchManager manager) =>
{
    bool deleted = await manager.DeleteTranscriptionAsync(messageId);
    return deleted ? Results.Ok(new { deleted = messageId }) : Results.BadRequest("Invalid messageId");
});

app.MapDelete("/api/transcriptions", async (HybridSearchManager manager) =>
{
    await manager.DeleteAllTranscriptionsAsync();
    return Results.Ok(new { status = "cleared" });
});

app.MapGet("/api/search", (string q, int? topK, double? bm25Weight, double? vectorWeight, HybridSearchManager manager) =>
{
    var results = manager.Search(
        q,
        topK is > 0 ? topK.Value : 5,
        null,
        bm25Weight ?? 0.5,
        vectorWeight ?? 0.5);
    return Results.Ok(results);
});

app.MapPost("/api/search", (SearchRequest req, HybridSearchManager manager) =>
{
    var results = manager.Search(
        req.Query,
        req.TopK > 0 ? req.TopK : 5,
        req.QueryEmbedding,
        req.Bm25Weight,
        req.VectorWeight);
    return Results.Ok(results);
});

app.Run();

public record SearchRequest(
    string Query,
    int TopK = 5,
    float[]? QueryEmbedding = null,
    double Bm25Weight = 0.5,
    double VectorWeight = 0.5
);
