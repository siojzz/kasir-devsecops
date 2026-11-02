
import {
  useCallback,
  useEffect,
  useState,
} from "react";

import Login from "./Login.jsx";
import ProductList from "./components/Productlist.jsx";
import CashierPage from "./components/CashierPage.jsx";
import TransactionHistory from "./components/TransactionHistory.jsx";
import AdminDashboard from "./admin/AdminDashboard.jsx";
import { transactions as initialTransactions } from "./data/transactions.js";
import "./App.css";

function App() {
  const [halaman, setHalaman] = useState("login");
  const [currentUser, setCurrentUser] = useState(null);
  const [csrfToken, setCsrfToken] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);
  const [authMessage, setAuthMessage] = useState("");

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoryRecords, setCategoryRecords] = useState([]);
  const [stockMovements, setStockMovements] = useState([]);

  // Riwayat transaksi masih menunggu integrasi API dari anggota tim.
  const transactions = initialTransactions;

  // Mengambil produk dan kategori dari PostgreSQL.
  const loadCatalog = useCallback(async () => {
    const [categoryResponse, productResponse] = await Promise.all([
      fetch("/api/categories", {
        credentials: "same-origin",
      }),
      fetch("/api/products", {
        credentials: "same-origin",
      }),
    ]);

    if (!categoryResponse.ok || !productResponse.ok) {
      throw new Error("Gagal mengambil data produk dari server.");
    }

    const categoryResult = await categoryResponse.json();
    const productResult = await productResponse.json();

    const categoryData = categoryResult.data.map((item) => ({
      id: Number(item.id),
      name: item.name,
    }));

    const productData = productResult.data.map((item) => ({
      id: Number(item.id),
      name: item.name,
      category: item.category_name,
      categoryId: Number(item.category_id),
      price: Number(item.price),
      stock: Number(item.stock),
    }));

    setCategoryRecords(categoryData);
    setCategories(categoryData.map((item) => item.name));
    setProducts(productData);
  }, []);

  // Memulihkan session ketika aplikasi dibuka atau di-refresh.
  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "same-origin",
        });

        if (response.status === 401) return;

        if (!response.ok) {
          throw new Error("Gagal memeriksa session.");
        }

        const result = await response.json();

        const csrfResponse = await fetch("/api/auth/csrf", {
          credentials: "same-origin",
        });

        if (!csrfResponse.ok) {
          throw new Error("Gagal mendapatkan token keamanan.");
        }

        const csrfResult = await csrfResponse.json();

        if (cancelled) return;

        setCurrentUser(result.user);
        setCsrfToken(csrfResult.csrfToken);

        if (result.user.role === "ADMIN") {
          setHalaman("admin");
        } else if (result.user.role === "KASIR") {
          setHalaman("kasir");
        } else {
          setCurrentUser(null);
          return;
        }

        await loadCatalog();
      } catch (error) {
        if (!cancelled) {
          console.error("Gagal memulihkan session:", error);
          setAuthMessage(error.message);
        }
      } finally {
        if (!cancelled) {
          setCheckingSession(false);
        }
      }
    }

    restoreSession();

    return () => {
      cancelled = true;
    };
  }, [loadCatalog]);

  // Menangani login dari backend.
  async function handleLogin(user, token) {
  setCheckingSession(true);
  setAuthMessage("");

  try {
    await loadCatalog();

    setCurrentUser(user);
    setCsrfToken(token);

    if (user.role === "ADMIN") {
      setHalaman("admin");
    } else if (user.role === "KASIR") {
      setHalaman("kasir");
    } else {
      throw new Error("Role pengguna tidak dikenali.");
    }
  } catch (error) {
    setCurrentUser(null);
    setCsrfToken("");
    setAuthMessage(error.message);
  } finally {
    setCheckingSession(false);
  }
}

  // Membatasi navigasi berdasarkan role.
  function handleNavigate(page) {
    if (!currentUser) return;

    const allowedPages =
      currentUser.role === "ADMIN"
        ? ["admin", "produk", "riwayat-admin"]
        : currentUser.role === "KASIR"
          ? ["kasir", "produk", "riwayat"]
          : [];

    if (allowedPages.includes(page)) {
      setHalaman(page);
    }
  }

  // Logout melalui backend.
  async function handleLogout() {
    setAuthMessage("");

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "x-csrf-token": csrfToken,
        },
      });

      if (!response.ok && response.status !== 401) {
        const result = await response.json().catch(() => null);

        throw new Error(
          result?.message || "Logout gagal. Silakan coba lagi."
        );
      }

      setCurrentUser(null);
      setCsrfToken("");
      setProducts([]);
      setCategories([]);
      setCategoryRecords([]);
      setStockMovements([]);
      setHalaman("login");
    } catch (error) {
      setAuthMessage(error.message);
    }
  }

  // Mencatat perubahan stok untuk tampilan sesi saat ini.
  function handleStockChange({
    productId,
    productName,
    previousStock,
    newStock,
    reason,
  }) {
    if (previousStock === newStock) return;

    const now = new Date();

    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    setStockMovements((current) => [
      {
        id: `${Date.now()}-${productId}`,
        productId,
        productName,
        type: newStock > previousStock ? "Masuk" : "Keluar",
        quantity: Math.abs(newStock - previousStock),
        previousStock,
        newStock,
        reason,
        date,
      },
      ...current,
    ]);
  }

  if (checkingSession) {
    return <p>Memeriksa session...</p>;
  }

  if (!currentUser) {
    return (
      <>
        <Login onLogin={handleLogin} />
        {authMessage && (
          <p className="message" role="alert">
            {authMessage}
          </p>
        )}
      </>
    );
  }

  return (
    <>
      <nav className="preview-menu" aria-label="Navigasi aplikasi">
        <span>
          {currentUser.name} ({currentUser.role})
        </span>

        {currentUser.role === "ADMIN" && (
          <>
            <button
              type="button"
              onClick={() => handleNavigate("admin")}
            >
              Dashboard Admin
            </button>

            <button
              type="button"
              onClick={() => handleNavigate("produk")}
            >
              Daftar Produk
            </button>

            <button
              type="button"
              onClick={() => handleNavigate("riwayat-admin")}
            >
              Riwayat Transaksi
            </button>
          </>
        )}

        {currentUser.role === "KASIR" && (
          <>
            <button
              type="button"
              onClick={() => handleNavigate("kasir")}
            >
              Kasir
            </button>

            <button
              type="button"
              onClick={() => handleNavigate("produk")}
            >
              Daftar Produk
            </button>

            <button
              type="button"
              onClick={() => handleNavigate("riwayat")}
            >
              Riwayat Kasir
            </button>
          </>
        )}

        <button type="button" onClick={handleLogout}>
          Logout
        </button>
      </nav>

      {authMessage && (
        <p className="message" role="alert">
          {authMessage}
        </p>
      )}

      {halaman === "kasir" && (
        <CashierPage
          products={products}
          categories={categories}
          csrfToken={csrfToken}
          onRefreshProducts={loadCatalog}
        />
      )}

      {halaman === "produk" && (
        <ProductList
          products={products}
          categories={categories}
        />
      )}

      {halaman === "riwayat" && (
        <TransactionHistory
          role="KASIR"
          cashierId={currentUser.id}
          transactions={transactions}
        />
      )}

      {halaman === "admin" && (
        <AdminDashboard
          onOpenHistory={() => handleNavigate("riwayat-admin")}
          products={products}
          categories={categories}
          categoryRecords={categoryRecords}
          csrfToken={csrfToken}
          stockMovements={stockMovements}
          onStockChange={handleStockChange}
          onRefreshProducts={loadCatalog}
        />
      )}

      {halaman === "riwayat-admin" && (
        <TransactionHistory
          role="ADMIN"
          transactions={transactions}
        />
      )}
    </>
  );
}

export default App;
