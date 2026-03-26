using Microsoft.Data.Sqlite;
using Mission11_API.Models;

var builder = WebApplication.CreateBuilder(args);

// CORS policy so the React dev server can call the API.
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowReact", policy =>
    {
        policy.WithOrigins("http://localhost:3000")
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("AllowReact");

static string GetDbPath()
{
    // This is copied into the API output directory, so BaseDirectory should work.
    var baseDir = AppContext.BaseDirectory;
    var candidates = new[]
    {
        Path.Combine(baseDir, "Bookstore.sqlite"),
        Path.Combine(Directory.GetCurrentDirectory(), "Bookstore.sqlite"),
        Path.Combine(Directory.GetCurrentDirectory(), "..", "Bookstore.sqlite")
    };

    foreach (var c in candidates)
    {
        if (File.Exists(c))
            return c;
    }

    throw new FileNotFoundException("Could not find Bookstore.sqlite.", candidates[^1]);
}

app.MapGet("/api/books/categories", () =>
{
    var dbPath = GetDbPath();
    var connectionString = $"Data Source={dbPath}";

    using var connection = new SqliteConnection(connectionString);
    connection.Open();

    var categories = new List<string>();
    var sql = @"
        SELECT DISTINCT Category
        FROM Books
        ORDER BY Category ASC;";
    using var cmd = new SqliteCommand(sql, connection);
    using var reader = cmd.ExecuteReader();
    while (reader.Read())
    {
        var c = reader["Category"].ToString();
        if (!string.IsNullOrWhiteSpace(c))
            categories.Add(c);
    }

    return Results.Ok(categories);
});

app.MapGet("/api/books", (int? page, int? pageSize, string? sortDir, string? category) =>
{
    var p = page.GetValueOrDefault(1);
    var ps = pageSize.GetValueOrDefault(5);

    if (p < 1) p = 1;
    if (ps < 1) ps = 5;
    ps = Math.Min(ps, 50);

    // Only support ordering by title, as required by the assignment.
    var dir = (sortDir ?? "asc").Trim().ToLowerInvariant();
    var order = dir == "desc" ? "DESC" : "ASC";

    var offset = (p - 1) * ps;

    var dbPath = GetDbPath();
    var connectionString = $"Data Source={dbPath}";

    using var connection = new SqliteConnection(connectionString);
    connection.Open();

    var hasCategoryFilter = !string.IsNullOrWhiteSpace(category);
    var normalizedCategory = (category ?? string.Empty).Trim();

    var totalSql = hasCategoryFilter
        ? "SELECT COUNT(*) FROM Books WHERE Category = @category;"
        : "SELECT COUNT(*) FROM Books;";
    using var totalCmd = new SqliteCommand(totalSql, connection);
    if (hasCategoryFilter)
    {
        totalCmd.Parameters.AddWithValue("@category", normalizedCategory);
    }
    var totalCountObj = totalCmd.ExecuteScalar();
    var totalCount = Convert.ToInt32(totalCountObj);

    var books = new List<Book>();
    var sql = hasCategoryFilter
        ? $@"
        SELECT
            BookID, Title, Author, Publisher, ISBN,
            Classification, Category, PageCount, Price
        FROM Books
        WHERE Category = @category
        ORDER BY Title {order}
        LIMIT @limit OFFSET @offset;"
        : $@"
        SELECT
            BookID, Title, Author, Publisher, ISBN,
            Classification, Category, PageCount, Price
        FROM Books
        ORDER BY Title {order}
        LIMIT @limit OFFSET @offset;";

    using var cmd = new SqliteCommand(sql, connection);
    if (hasCategoryFilter)
    {
        cmd.Parameters.AddWithValue("@category", normalizedCategory);
    }
    cmd.Parameters.AddWithValue("@limit", ps);
    cmd.Parameters.AddWithValue("@offset", offset);

    using var reader = cmd.ExecuteReader();
    while (reader.Read())
    {
        books.Add(new Book
        {
            BookID = Convert.ToInt32(reader["BookID"]),
            Title = reader["Title"].ToString() ?? string.Empty,
            Author = reader["Author"].ToString() ?? string.Empty,
            Publisher = reader["Publisher"].ToString() ?? string.Empty,
            ISBN = reader["ISBN"].ToString() ?? string.Empty,
            Classification = reader["Classification"].ToString() ?? string.Empty,
            Category = reader["Category"].ToString() ?? string.Empty,
            PageCount = Convert.ToInt32(reader["PageCount"]),
            Price = Convert.ToDecimal(reader["Price"])
        });
    }

    var totalPages = totalCount == 0 ? 1 : (int)Math.Ceiling(totalCount / (double)ps);

    return Results.Ok(new PagedBooksResponse
    {
        Items = books,
        TotalCount = totalCount,
        Page = p,
        PageSize = ps,
        TotalPages = totalPages
    });
});

app.Run();
