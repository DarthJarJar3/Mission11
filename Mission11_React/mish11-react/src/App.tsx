import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import AdminBooks from './components/AdminBooks';
import BooksList from './components/BooksList';

function App() {
  return (
    <BrowserRouter>
      <div className="container py-4">
        <header className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
          <h1 className="mb-0">Hilton's Online Bookshop</h1>
          <nav className="d-flex gap-3">
            <Link to="/">Shop</Link>
            <Link to="/adminbooks">Admin books</Link>
          </nav>
        </header>
        <Routes>
          <Route path="/" element={<BooksList />} />
          <Route path="/adminbooks" element={<AdminBooks />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
