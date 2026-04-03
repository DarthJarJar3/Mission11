using Microsoft.Data.Sqlite;
using Mission11_API.Models;

var builder = WebApplication.CreateBuilder(args);

var corsOrigins = builder.Configuration.GetSection("CorsOrigins").Get<string[]>()
    ?? new[] { "http://localhost:3000" };

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowReact", policy =>
    {
        policy.WithOrigins(corsOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

builder.Services.AddOpenApi();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("AllowReact");

static string GetDbPath()
{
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

static Book ReadBookFromReader(SqliteDataReader reader) => new()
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
};

static Book? GetBookById(SqliteConnection connection, int id)
{
    using var cmd = new SqliteCommand(
        """
        SELECT BookID, Title, Author, Publisher, ISBN, Classification, Category, PageCount, Price
        FROM Books
        WHERE BookID = @id;
        """, connection);
    cmd.Parameters.AddWithValue("@id", id);
    using var reader = cmd.ExecuteReader();
    return reader.Read() ? ReadBookFromReader(reader) : null;
}

static string? ValidateUpsert(UpsertBookRequest r)
{
    if (string.IsNullOrWhiteSpace(r.Title)) return "Title is required.";
    if (string.IsNullOrWhiteSpace(r.Author)) return "Author is required.";
    if (string.IsNullOrWhiteSpace(r.Publisher)) return "Publisher is required.";
    if (string.IsNullOrWhiteSpace(r.ISBN)) return "ISBN is required.";
    if (string.IsNullOrWhiteSpace(r.Classification)) return "Classification is required.";
    if (string.IsNullOrWhiteSpace(r.Category)) return "Category is required.";
    if (r.PageCount < 1) return "PageCount must be at least 1.";
    if (r.Price < 0) return "Price cannot be negative.";
    return null;
}

app.MapGet("/api/books/categories", () =>
{
    var dbPath = GetDbPath();
    var connectionString = $"Data Source={dbPath}";

    using var connection = new SqliteConnection(connectionString);
    connection.Open();

    var categories = new List<string>();
    const string sql = """
        SELECT DISTINCT Category
        FROM Books
        ORDER BY Category ASC;
        """;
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

app.MapGet("/api/books/all", () =>
{
    var dbPath = GetDbPath();
    using var connection = new SqliteConnection($"Data Source={dbPath}");
    connection.Open();

    var books = new List<Book>();
    const string sql = """
        SELECT BookID, Title, Author, Publisher, ISBN, Classification, Category, PageCount, Price
        FROM Books
        ORDER BY Title ASC;
        """;
    using var cmd = new SqliteCommand(sql, connection);
    using var reader = cmd.ExecuteReader();
    while (reader.Read())
        books.Add(ReadBookFromReader(reader));

    return Results.Ok(books);
});

app.MapGet("/api/books/{id:int}", (int id) =>
{
    var dbPath = GetDbPath();
    using var connection = new SqliteConnection($"Data Source={dbPath}");
    connection.Open();

    var book = GetBookById(connection, id);
    return book is null ? Results.NotFound() : Results.Ok(book);
});

app.MapPost("/api/books", (UpsertBookRequest body) =>
{
    var err = ValidateUpsert(body);
    if (err is not null)
        return Results.BadRequest(err);

    var dbPath = GetDbPath();
    using var connection = new SqliteConnection($"Data Source={dbPath}");
    connection.Open();

    const string sql = """
        INSERT INTO Books (Title, Author, Publisher, ISBN, Classification, Category, PageCount, Price)
        VALUES (@Title, @Author, @Publisher, @ISBN, @Classification, @Category, @PageCount, @Price);
        """;
    using var cmd = new SqliteCommand(sql, connection);
    cmd.Parameters.AddWithValue("@Title", body.Title.Trim());
    cmd.Parameters.AddWithValue("@Author", body.Author.Trim());
    cmd.Parameters.AddWithValue("@Publisher", body.Publisher.Trim());
    cmd.Parameters.AddWithValue("@ISBN", body.ISBN.Trim());
    cmd.Parameters.AddWithValue("@Classification", body.Classification.Trim());
    cmd.Parameters.AddWithValue("@Category", body.Category.Trim());
    cmd.Parameters.AddWithValue("@PageCount", body.PageCount);
    cmd.Parameters.AddWithValue("@Price", body.Price);
    cmd.ExecuteNonQuery();

    using var idCmd = new SqliteCommand("SELECT last_insert_rowid();", connection);
    var newId = Convert.ToInt32((long)idCmd.ExecuteScalar()!);
    var created = GetBookById(connection, newId);
    return created is null
        ? Results.Problem("Book was created but could not be reloaded.")
        : Results.Created($"/api/books/{newId}", created);
});

app.MapPut("/api/books/{id:int}", (int id, UpsertBookRequest body) =>
{
    var err = ValidateUpsert(body);
    if (err is not null)
        return Results.BadRequest(err);

    var dbPath = GetDbPath();
    using var connection = new SqliteConnection($"Data Source={dbPath}");
    connection.Open();

    if (GetBookById(connection, id) is null)
        return Results.NotFound();

    const string sql = """
        UPDATE Books SET
            Title = @Title,
            Author = @Author,
            Publisher = @Publisher,
            ISBN = @ISBN,
            Classification = @Classification,
            Category = @Category,
            PageCount = @PageCount,
            Price = @Price
        WHERE BookID = @id;
        """;
    using var cmd = new SqliteCommand(sql, connection);
    cmd.Parameters.AddWithValue("@id", id);
    cmd.Parameters.AddWithValue("@Title", body.Title.Trim());
    cmd.Parameters.AddWithValue("@Author", body.Author.Trim());
    cmd.Parameters.AddWithValue("@Publisher", body.Publisher.Trim());
    cmd.Parameters.AddWithValue("@ISBN", body.ISBN.Trim());
    cmd.Parameters.AddWithValue("@Classification", body.Classification.Trim());
    cmd.Parameters.AddWithValue("@Category", body.Category.Trim());
    cmd.Parameters.AddWithValue("@PageCount", body.PageCount);
    cmd.Parameters.AddWithValue("@Price", body.Price);
    cmd.ExecuteNonQuery();

    var updated = GetBookById(connection, id);
    return updated is null ? Results.NotFound() : Results.Ok(updated);
});

app.MapDelete("/api/books/{id:int}", (int id) =>
{
    var dbPath = GetDbPath();
    using var connection = new SqliteConnection($"Data Source={dbPath}");
    connection.Open();

    using var cmd = new SqliteCommand("DELETE FROM Books WHERE BookID = @id;", connection);
    cmd.Parameters.AddWithValue("@id", id);
    var rows = cmd.ExecuteNonQuery();
    return rows == 0 ? Results.NotFound() : Results.NoContent();
});

app.MapGet("/api/books", (int? page, int? pageSize, string? sortDir, string? category) =>
{
    var p = page.GetValueOrDefault(1);
    var ps = pageSize.GetValueOrDefault(5);

    if (p < 1) p = 1;
    if (ps < 1) ps = 5;
    ps = Math.Min(ps, 50);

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
        totalCmd.Parameters.AddWithValue("@category", normalizedCategory);
    var totalCountObj = totalCmd.ExecuteScalar();
    var totalCount = Convert.ToInt32(totalCountObj);

    var books = new List<Book>();
    var sql = hasCategoryFilter
        ? $"""
        SELECT
            BookID, Title, Author, Publisher, ISBN,
            Classification, Category, PageCount, Price
        FROM Books
        WHERE Category = @category
        ORDER BY Title {order}
        LIMIT @limit OFFSET @offset;
        """
        : $"""
        SELECT
            BookID, Title, Author, Publisher, ISBN,
            Classification, Category, PageCount, Price
        FROM Books
        ORDER BY Title {order}
        LIMIT @limit OFFSET @offset;
        """;

    using var cmd = new SqliteCommand(sql, connection);
    if (hasCategoryFilter)
        cmd.Parameters.AddWithValue("@category", normalizedCategory);
    cmd.Parameters.AddWithValue("@limit", ps);
    cmd.Parameters.AddWithValue("@offset", offset);

    using var reader = cmd.ExecuteReader();
    while (reader.Read())
        books.Add(ReadBookFromReader(reader));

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
