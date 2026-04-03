import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiUrl } from '../apiConfig';
import { Book } from '../types';

const emptyForm = {
  title: '',
  author: '',
  publisher: '',
  isbn: '',
  classification: '',
  category: '',
  pageCount: 1,
  price: 0,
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

export default function AdminBooks() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);

  const loadBooks = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/books/all'));
      if (!res.ok) throw new Error(`Failed to load books (${res.status})`);
      const data = await res.json();
      setBooks((Array.isArray(data) ? data : []).map((b: any) => normalizeBook(b)));
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load books.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBooks();
  }, []);

  const startAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const startEdit = (b: Book) => {
    setEditingId(b.bookID);
    setForm({
      title: b.title,
      author: b.author,
      publisher: b.publisher,
      isbn: b.isbn,
      classification: b.classification,
      category: b.category,
      pageCount: b.pageCount,
      price: b.price,
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const body = {
      title: form.title.trim(),
      author: form.author.trim(),
      publisher: form.publisher.trim(),
      isbn: form.isbn.trim(),
      classification: form.classification.trim(),
      category: form.category.trim(),
      pageCount: form.pageCount,
      price: form.price,
    };

    try {
      if (editingId === null) {
        const res = await fetch(apiUrl('/api/books'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const t = await res.text();
          throw new Error(t || `Create failed (${res.status})`);
        }
      } else {
        const res = await fetch(apiUrl(`/api/books/${editingId}`), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const t = await res.text();
          throw new Error(t || `Update failed (${res.status})`);
        }
      }
      setForm(emptyForm);
      setEditingId(null);
      await loadBooks();
    } catch (err: any) {
      setError(err?.message ?? 'Save failed.');
    }
  };

  const remove = async (id: number, title: string) => {
    if (!window.confirm(`Delete "${title}"?`)) return;
    setError(null);
    try {
      const res = await fetch(apiUrl(`/api/books/${id}`), { method: 'DELETE' });
      if (!res.ok && res.status !== 204) {
        throw new Error(`Delete failed (${res.status})`);
      }
      if (editingId === id) startAdd();
      await loadBooks();
    } catch (err: any) {
      setError(err?.message ?? 'Delete failed.');
    }
  };

  return (
    <div>
      <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <h2 className="mb-0">Admin — Books</h2>
        <Link to="/" className="btn btn-outline-secondary">
          Back to shop
        </Link>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <div className="card mb-4">
        <div className="card-body">
          <h5 className="card-title">{editingId === null ? 'Add book' : `Edit book #${editingId}`}</h5>
          <form onSubmit={submit} className="row g-3">
            <div className="col-md-6">
              <label className="form-label">Title</label>
              <input
                className="form-control"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Author</label>
              <input
                className="form-control"
                value={form.author}
                onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Publisher</label>
              <input
                className="form-control"
                value={form.publisher}
                onChange={(e) => setForm((f) => ({ ...f, publisher: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">ISBN</label>
              <input
                className="form-control"
                value={form.isbn}
                onChange={(e) => setForm((f) => ({ ...f, isbn: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Classification</label>
              <input
                className="form-control"
                value={form.classification}
                onChange={(e) => setForm((f) => ({ ...f, classification: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Category</label>
              <input
                className="form-control"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Page count</label>
              <input
                type="number"
                min={1}
                className="form-control"
                value={form.pageCount}
                onChange={(e) => setForm((f) => ({ ...f, pageCount: Number(e.target.value) }))}
                required
              />
            </div>
            <div className="col-md-6">
              <label className="form-label">Price</label>
              <input
                type="number"
                min={0}
                step="0.01"
                className="form-control"
                value={form.price}
                onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))}
                required
              />
            </div>
            <div className="col-12 d-flex gap-2">
              <button type="submit" className="btn btn-primary">
                {editingId === null ? 'Create' : 'Save changes'}
              </button>
              {editingId !== null && (
                <button type="button" className="btn btn-outline-secondary" onClick={startAdd}>
                  Cancel edit
                </button>
              )}
            </div>
          </form>
        </div>
      </div>

      {loading && <p className="text-muted">Loading…</p>}

      <div className="table-responsive">
        <table className="table table-striped table-hover align-middle">
          <thead>
            <tr>
              <th>Title</th>
              <th>Author</th>
              <th>Category</th>
              <th>Price</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {books.map((b) => (
              <tr key={b.bookID}>
                <td>{b.title}</td>
                <td>{b.author}</td>
                <td>{b.category}</td>
                <td>${b.price.toFixed(2)}</td>
                <td className="text-end text-nowrap">
                  <button type="button" className="btn btn-sm btn-outline-primary me-2" onClick={() => startEdit(b)}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => remove(b.bookID, b.title)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {!loading && books.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-muted">
                  No books in the database.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
