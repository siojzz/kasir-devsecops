
import { useState } from "react";
import Login from "./Login.jsx";
import ProductList from "./components/Productlist.jsx";
import CashierPage from "./components/CashierPage.jsx";
import TransactionHistory from "./components/TransactionHistory.jsx";
import AdminDashboard from "./admin/AdminDashboard.jsx";
import { transactions as initialTransactions } from "./data/transactions.js";
import {
  initialProducts,
  initialCategories,
} from "./data/products.js";
import "./App.css";

function App() {
  const [halaman, setHalaman] = useState("login");
  const [transactions, setTransactions] = useState(initialTransactions);
  const [products, setProducts] = useState(initialProducts);
  const [categories, setCategories] = useState(initialCategories);
  const [stockMovements, setStockMovements] = useState([]);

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
        id: Date.now(),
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

  function handleCreateTransaction({ items, payment }) {
    const nextNumber = transactions.length + 1;
    const now = new Date();

    const date = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");

    const transaction = {
      id: Date.now(),
      code: `TRX-${String(nextNumber).padStart(3, "0")}`,
      date,
      cashierId: 2,
      cashier: "Kasir A",
      items,
      payment,
    };

    const movements = items.map((item) => {
      const product = products.find(
        (product) => product.id === item.productId
      );

      return {
        id: `${transaction.id}-${item.productId}`,
        productId: item.productId,
        productName: item.name,
        type: "Keluar",
        quantity: item.quantity,
        previousStock: product.stock,
        newStock: product.stock - item.quantity,
        reason: `Penjualan ${transaction.code}`,
        date,
      };
    });

    setProducts((current) =>
      current.map((product) => {
        const soldItem = items.find(
          (item) => item.productId === product.id
        );

        return soldItem
          ? { ...product, stock: product.stock - soldItem.quantity }
          : product;
      })
    );

    setStockMovements((current) => [...movements, ...current]);
    setTransactions((current) => [...current, transaction]);

    return transaction;
  }

  return (
    <>
      <nav className="preview-menu" aria-label="Navigasi preview">
        <button type="button" onClick={() => setHalaman("login")}>
          Login
        </button>

        <button type="button" onClick={() => setHalaman("kasir")}>
          Kasir
        </button>

        <button type="button" onClick={() => setHalaman("produk")}>
          Daftar Produk
        </button>

        <button type="button" onClick={() => setHalaman("riwayat")}>
          Riwayat Kasir
        </button>

        <button type="button" onClick={() => setHalaman("admin")}>
          Dashboard Admin
        </button>
      </nav>

      {halaman === "login" && <Login />}

      {halaman === "kasir" && (
        <CashierPage
          products={products}
          categories={categories}
          onCreateTransaction={handleCreateTransaction}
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
          cashierId={2}
          transactions={transactions}
        />
      )}

      {halaman === "admin" && (
        <AdminDashboard
          products={products}
          setProducts={setProducts}
          categories={categories}
          setCategories={setCategories}
          stockMovements={stockMovements}
          onStockChange={handleStockChange}
          onOpenHistory={() => setHalaman("riwayat-admin")}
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
