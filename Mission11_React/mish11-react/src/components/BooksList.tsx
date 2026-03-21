import { useEffect, useMemo, useState } from 'react';

type Book = {
  bookID: number;
  title: string;
  author: string;
  publisher: string;
  isbn: string;
  classification: string;
  category: string;
  pageCount: number;
  price: number;
};

type PagedBooksResponse = {
  items: Book[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

function normalizeBook(raw: any): Book {
  return {
    bookID: Number(raw.bookID ?? raw.BookID),
    title: String(raw.title ?? raw.Title ?? ''),
    author: String(raw.author ?? raw.Author ?? ''),
    publisher: String(raw.publisher ?? raw.Publisher ?? ''),
    isbn: String(raw.isbn ?? raw.ISBN ?? ''),
    classification: String(raw.classification ?? raw.Classification ?? ''),
    category: String(raw.category ?? raw.Category ?? ''),
    pageCount: Number(raw.pageCount ?? raw.PageCount),
    price: Number(raw.price ?? raw.Price),
  };
}

function toCurrency(value: number) {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(safe);
}

export default function BooksList() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const url = `http://localhost:5021/api/books?page=${page}&pageSize=${pageSize}&sortDir=${sortDir}`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) {
          throw new Error(`Request failed (${res.status})`);
        }

        const data: any = await res.json();

        const response: Partial<PagedBooksResponse> = {
          items: (data.items ?? data.Items ?? []).map((b: any) => normalizeBook(b)),
          totalCount: Number(data.totalCount ?? data.TotalCount ?? 0),
          page: Number(data.page ?? data.Page ?? 1),
          pageSize: Number(data.pageSize ?? data.PageSize ?? pageSize),
          totalPages: Number(data.totalPages ?? data.TotalPages ?? 1),
        };

        setBooks(response.items ?? []);
        setTotalCount(response.totalCount ?? 0);
        setPage(response.page ?? page);
        setPageSize(response.pageSize ?? pageSize);
        setTotalPages(response.totalPages ?? 1);
      } catch (e: any) {
        if (e?.name !== 'AbortError') {
          setError(e?.message ?? 'Failed to load books.');
        }
      } finally {
        setLoading(false);
      }
    }

    load();

    return () => controller.abort();
  }, [page, pageSize, sortDir]);

  const paginationItems = useMemo(() => {
    const safeTotal = Math.max(1, totalPages);
    if (safeTotal <= 7) return Array.from({ length: safeTotal }, (_, i) => i + 1);

    const items: Array<number | '...'> = [];
    items.push(1);

    if (page - 2 > 2) items.push('...');

    const start = Math.max(2, page - 2);
    const end = Math.min(safeTotal - 1, page + 2);
    for (let i = start; i <= end; i++) items.push(i);

    if (page + 2 < safeTotal - 1) items.push('...');
    items.push(safeTotal);
    return items;
  }, [page, totalPages]);

  const prevDisabled = page <= 1 || loading;
  const nextDisabled = page >= totalPages || loading;

  return (
    <div>
      <div className="row g-3 align-items-end mb-3">
        <div className="col-12 col-md-4">
          <label className="form-label mb-1">Results per page</label>
          <select
            className="form-select"
            value={pageSize}
            disabled={loading}
            onChange={(e) => {
              const next = Number(e.target.value);
              setPage(1);
              setPageSize(next);
            }}
          >
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>

        <div className="col-12 col-md-4">
          <label className="form-label mb-1">Sort by Title</label>
          <select
            className="form-select"
            value={sortDir}
            disabled={loading}
            onChange={(e) => {
              const next = e.target.value === 'desc' ? 'desc' : 'asc';
              setPage(1);
              setSortDir(next);
            }}
          >
            <option value="asc">Title (A-Z)</option>
            <option value="desc">Title (Z-A)</option>
          </select>
        </div>

        <div className="col-12 col-md-4">
          <div className="text-md-end text-start">
            <div className="text-muted">
              Showing page {page} of {Math.max(1, totalPages)} ({totalCount} total books)
            </div>
          </div>
        </div>
      </div>

      {loading && <div className="text-muted mb-2">Loading...</div>}
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <div className="table-responsive">
        <table className="table table-striped table-hover align-middle">
          <thead>
            <tr>
              <th>Title</th>
              <th>Author</th>
              <th>Publisher</th>
              <th>ISBN</th>
              <th>Classification</th>
              <th>Category</th>
              <th>Pages</th>
              <th>Price</th>
            </tr>
          </thead>
          <tbody>
            {books.map((b) => (
              <tr key={b.bookID}>
                <td>{b.title}</td>
                <td>{b.author}</td>
                <td>{b.publisher}</td>
                <td className="text-nowrap">{b.isbn}</td>
                <td>{b.classification}</td>
                <td>{b.category}</td>
                <td className="text-nowrap">{b.pageCount}</td>
                <td className="text-nowrap">{toCurrency(b.price)}</td>
              </tr>
            ))}
            {!loading && books.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center text-muted">
                  No books found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <nav aria-label="Books pagination">
        <ul className="pagination justify-content-center">
          <li className={`page-item ${prevDisabled ? 'disabled' : ''}`}>
            <button
              type="button"
              className="page-link"
              disabled={prevDisabled}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
          </li>

          {paginationItems.map((item, idx) => {
            if (item === '...') {
              return (
                <li key={`ellipsis-${idx}`} className="page-item disabled">
                  <span className="page-link">...</span>
                </li>
              );
            }

            const num = item;
            const isActive = num === page;
            return (
              <li key={num} className={`page-item ${isActive ? 'active' : ''}`}>
                <button
                  type="button"
                  className="page-link"
                  disabled={loading}
                  onClick={() => setPage(num)}
                >
                  {num}
                </button>
              </li>
            );
          })}

          <li className={`page-item ${nextDisabled ? 'disabled' : ''}`}>
            <button
              type="button"
              className="page-link"
              disabled={nextDisabled}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}

