
import { useState } from "react";
import Login from "./Login.jsx";
import ProductList from "./components/Productlist.jsx";
import TransactionHistory from "./components/TransactionHistory.jsx";
import "./App.css";

function App() {
  // Menentukan halaman yang sedang ditampilkan
  const [halaman, setHalaman] = useState("login");

  return (
    <>
      {/* Navigasi sementara untuk preview frontend */}
      <nav className="preview-menu" aria-label="Navigasi halaman">
        <button
          type="button"
          onClick={() => setHalaman("login")}
          aria-pressed={halaman === "login"}
        >
          Login
        </button>

        <button
          type="button"
          onClick={() => setHalaman("produk")}
          aria-pressed={halaman === "produk"}
        >
          Daftar Produk
        </button>

        <button
          type="button"
          onClick={() => setHalaman("riwayat")}
          aria-pressed={halaman === "riwayat"}
        >
          Riwayat Transaksi
        </button>
      </nav>

      {/* Halaman Login */}
      {halaman === "login" && <Login />}

      {/* Halaman Daftar Produk */}
      {halaman === "produk" && <ProductList />}

      {/* Halaman Riwayat Transaksi */}
      {halaman === "riwayat" && (
        <TransactionHistory
          role="KASIR"
          cashierId={2}
        />
      )}
    </>
  );
}

export default App;
