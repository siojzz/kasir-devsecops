
import { useState } from "react";
import Login from "./Login.jsx";
import ProductList from "./components/Productlist.jsx";
import TransactionHistory from "./components/TransactionHistory.jsx";
import AdminDashboard from "./admin/AdminDashboard.jsx";
import "./App.css";

function App() {
  const [halaman, setHalaman] = useState("login");

  return (
    <>
      {/* Navigasi sementara selama pengembangan frontend */}
      <nav className="preview-menu" aria-label="Navigasi preview">
        <button
          type="button"
          onClick={() => setHalaman("login")}
        >
          Login
        </button>

        <button
          type="button"
          onClick={() => setHalaman("produk")}
        >
          Daftar Produk
        </button>

        <button
          type="button"
          onClick={() => setHalaman("riwayat")}
        >
          Riwayat Kasir
        </button>

        <button
          type="button"
          onClick={() => setHalaman("admin")}
        >
          Dashboard Admin
        </button>
      </nav>

      {halaman === "login" && <Login />}

      {halaman === "produk" && <ProductList />}

      {halaman === "riwayat" && (
        <TransactionHistory
          role="KASIR"
          cashierId={2}
        />
      )}

      {halaman === "admin" && (
        <AdminDashboard
          onOpenHistory={() => setHalaman("riwayat-admin")}
        />
      )}

      {halaman === "riwayat-admin" && (
        <TransactionHistory role="ADMIN" />
      )}
    </>
  );
}

export default App;
