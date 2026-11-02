
import { useState } from "react";
import CashierAccounts from "./CashierAccountsLive.jsx";
import SalesReport from "./SalesReportLive.jsx";
import ProductManagement from "./ProductManagement.jsx";
import "./AdminDashboard.css";

const initialAccounts = [
  {
    id: 1,
    name: "Kasir A",
    email: "kasir.a@example.test",
    isActive: true,
  },
  {
    id: 2,
    name: "Kasir B",
    email: "kasir.b@example.test",
    isActive: true,
  },
];

export default function AdminDashboard({
  onOpenHistory,
  products,
  categories,
  categoryRecords,
  csrfToken,
  stockMovements,
  onStockChange,
  onRefreshProducts,
}) {
  const [page, setPage] = useState("dashboard");
  const [accounts, setAccounts] = useState(initialAccounts);

  return (
    <div className="admin-page">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <h2>Kasir DevSecOps</h2>
          <p>Admin</p>
        </div>

        <nav className="admin-navigation" aria-label="Navigasi Admin">
          <button
            type="button"
            className={page === "dashboard" ? "admin-nav-active" : ""}
            onClick={() => setPage("dashboard")}
          >
            Dashboard
          </button>

          <button
            type="button"
            className={page === "akun" ? "admin-nav-active" : ""}
            onClick={() => setPage("akun")}
          >
            Akun Kasir
          </button>

          <button
            type="button"
            className={page === "produk" ? "admin-nav-active" : ""}
            onClick={() => setPage("produk")}
          >
            Produk dan Stok
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            disabled={!onOpenHistory}
          >
            Riwayat Transaksi
          </button>

          <button
            type="button"
            className={page === "laporan" ? "admin-nav-active" : ""}
            onClick={() => setPage("laporan")}
          >
            Laporan Penjualan
          </button>
        </nav>
      </aside>

      <main className="admin-main">
        {page === "akun" ? (
          <CashierAccounts
            accounts={accounts}
            setAccounts={setAccounts}
            csrfToken={csrfToken}
          />
        ) : page === "laporan" ? (
          <SalesReport />
        ) : page === "produk" ? (
          <ProductManagement
            products={products}
            categories={categories}
            categoryRecords={categoryRecords}
            csrfToken={csrfToken}
            stockMovements={stockMovements}
            onStockChange={onStockChange}
            onRefreshProducts={onRefreshProducts}
          />
        ) : (
          <>
            <header className="admin-header">
              <h1>Dashboard Admin</h1>
              <p>Menu pengelolaan aplikasi kasir.</p>
            </header>

            <section className="admin-section">
              <h2>Menu Pengelolaan</h2>

              <ul className="admin-menu-list">
                <li className="admin-menu-item">
                  <div className="admin-menu-text">
                    <h3>Akun Kasir</h3>
                    <p>Tambah, edit, dan nonaktifkan akun kasir.</p>
                  </div>

                  <button
                    type="button"
                    className="admin-open-button"
                    onClick={() => setPage("akun")}
                  >
                    Buka
                  </button>
                </li>

                <li className="admin-menu-item">
                  <div className="admin-menu-text">
                    <h3>Produk dan Stok</h3>
                    <p>
                      Pengelolaan produk, kategori, harga, dan stok.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="admin-open-button"
                    onClick={() => setPage("produk")}
                  >
                    Buka
                  </button>
                </li>

                <li className="admin-menu-item">
                  <div className="admin-menu-text">
                    <h3>Riwayat Transaksi</h3>
                    <p>Lihat transaksi dan cetak ulang struk.</p>
                  </div>

                  {onOpenHistory ? (
                    <button
                      type="button"
                      className="admin-open-button"
                      onClick={onOpenHistory}
                    >
                      Buka
                    </button>
                  ) : (
                    <span className="admin-pending">
                      Belum tersedia
                    </span>
                  )}
                </li>

                <li className="admin-menu-item">
                  <div className="admin-menu-text">
                    <h3>Laporan Penjualan</h3>
                    <p>
                      Total penjualan, jumlah transaksi, dan unit terjual.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="admin-open-button"
                    onClick={() => setPage("laporan")}
                  >
                    Buka
                  </button>
                </li>
              </ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
