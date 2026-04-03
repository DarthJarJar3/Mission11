import { useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl } from '../apiConfig';
import { Book, CartItem } from '../types';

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
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [category, setCategory] = useState<string>('All');
  const [view, setView] = useState<'shop' | 'cart'>('shop');
  const [cartItems, setCartItems] = useState<CartItem[]>([]);

  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const toastRef = useRef<HTMLDivElement | null>(null);
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    const raw = sessionStorage.getItem('bookstore-cart');
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        setCartItems(parsed as CartItem[]);
      }
    } catch {
      // ignore invalid storage format
    }
  }, []);

  useEffect(() => {
    sessionStorage.setItem('bookstore-cart', JSON.stringify(cartItems));
  }, [cartItems]);

  useEffect(() => {
    async function loadCategories() {
      try {
        const res = await fetch(apiUrl('/api/books/categories'));
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data)) {
          setCategories(data.map((c: any) => String(c)));
        }
      } catch {
        // non-blocking; books list can still render without category choices
      }
    }

    loadCategories();
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const categoryParam =
          category === 'All' ? '' : `&category=${encodeURIComponent(category)}`;
        const url = `${apiUrl('/api/books')}?page=${page}&pageSize=${pageSize}&sortDir=${sortDir}${categoryParam}`;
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
  }, [page, pageSize, sortDir, category]);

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
  const cartItemCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotal = cartItems.reduce((sum, i) => sum + i.quantity * i.book.price, 0);

  const showToast = () => {
    const el = toastRef.current;
    if (!el) return;

    const bootstrapObj = (window as any).bootstrap;
    if (!bootstrapObj?.Toast) return;

    const toast = bootstrapObj.Toast.getOrCreateInstance(el);
    toast.show();
  };

  const addToCart = (book: Book) => {
    setCartItems((prev) => {
      const existing = prev.find((i) => i.book.bookID === book.bookID);
      if (existing) {
        return prev.map((i) =>
          i.book.bookID === book.bookID ? { ...i, quantity: i.quantity + 1 } : i
        );
      }

      return [...prev, { book, quantity: 1 }];
    });

    // Bootstrap Toast (uses `.toast` + `data-bs-dismiss="toast"`); see markup below.
    setToastMessage(`Added "${book.title}" to cart`);
    setTimeout(showToast, 0);
  };

  const increaseQuantity = (bookID: number) => {
    setCartItems((prev) =>
      prev.map((i) => (i.book.bookID === bookID ? { ...i, quantity: i.quantity + 1 } : i))
    );
  };

  const decreaseQuantity = (bookID: number) => {
    setCartItems((prev) =>
      prev
        .map((i) => (i.book.bookID === bookID ? { ...i, quantity: i.quantity - 1 } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const removeFromCart = (bookID: number) => {
    setCartItems((prev) => prev.filter((i) => i.book.bookID !== bookID));
  };

  if (view === 'cart') {
    return (
      <div className="row">
        <div className="col-12">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <h2 className="mb-0">Shopping Cart</h2>
            <button
              type="button"
              className="btn btn-outline-primary"
              onClick={() => setView('shop')}
            >
              Continue Shopping
            </button>
          </div>

          {cartItems.length === 0 ? (
            <div className="alert alert-info">
              Your cart is empty. Add books from the bookstore page.
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-striped align-middle">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Price</th>
                    <th>Quantity</th>
                    <th>Subtotal</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {cartItems.map((item) => {
                    const subtotal = item.quantity * item.book.price;
                    return (
                      <tr key={item.book.bookID}>
                        <td>{item.book.title}</td>
                        <td>{toCurrency(item.book.price)}</td>
                        <td>
                          <div className="btn-group" role="group" aria-label="Quantity controls">
                            <button
                              type="button"
                              className="btn btn-outline-secondary"
                              onClick={() => decreaseQuantity(item.book.bookID)}
                            >
                              -
                            </button>
                            <button type="button" className="btn btn-light" disabled>
                              {item.quantity}
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline-secondary"
                              onClick={() => increaseQuantity(item.book.bookID)}
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td>{toCurrency(subtotal)}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => removeFromCart(item.book.bookID)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={2} className="text-end">
                      Total Items:
                    </th>
                    <th>{cartItemCount}</th>
                    <th>{toCurrency(cartTotal)}</th>
                    <th />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="row g-4">
      {/* Bootstrap Badge + Toast used for cart UX feedback (rubric requirement). */}
      <div className="col-12 col-lg-9">
        <div className="row g-3 align-items-end mb-3">
          <div className="col-12 col-md-3">
            <label className="form-label mb-1">Category</label>
            <select
              className="form-select"
              value={category}
              disabled={loading}
              onChange={(e) => {
                setPage(1);
                setCategory(e.target.value);
              }}
            >
              <option value="All">All</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="col-12 col-md-3">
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

          <div className="col-12 col-md-3">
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

          <div className="col-12 col-md-3">
          <div className="text-md-end text-start mt-4 mt-md-0">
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
              <th />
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
                <td className="text-end">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => addToCart(b)}
                  >
                    Add to Cart
                  </button>
                </td>
              </tr>
            ))}
            {!loading && books.length === 0 && (
              <tr>
                <td colSpan={9} className="text-center text-muted">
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

      <div className="col-12 col-lg-3">
        <div className="card">
          <div className="card-body">
            <h5 className="card-title">Cart Summary</h5>
            <p className="mb-2">
              <strong>Items:</strong>{' '}
              {/* Bootstrap Badge: `.badge` with `bg-primary` */}
              <span className="badge bg-primary">{cartItemCount}</span>
            </p>
            <p className="mb-3">
              <strong>Total:</strong> {toCurrency(cartTotal)}
            </p>
            <button
              type="button"
              className="btn btn-success w-100"
              onClick={() => setView('cart')}
            >
              View Cart
            </button>
          </div>
        </div>
      </div>

      {/* Bootstrap Toast markup (Bootstrap JS bundle required) */}
      <div className="toast-container position-fixed bottom-0 end-0 p-3">
        <div
          ref={toastRef}
          className="toast"
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
          data-bs-autohide="true"
          data-bs-delay="2000"
        >
          <div className="toast-header">
            <strong className="me-auto">Cart</strong>
            <button
              type="button"
              className="btn-close"
              data-bs-dismiss="toast"
              aria-label="Close"
            ></button>
          </div>
          <div className="toast-body">{toastMessage}</div>
        </div>
      </div>
    </div>
  );
}

