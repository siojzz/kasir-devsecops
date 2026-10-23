
import { useState } from "react";
import "./products.css";

const products = [
  { id: 1, name: "Americano", category: "Coffee", price: 18000, stock: 25 },
  { id: 2, name: "Kopi Susu", category: "Coffee", price: 22000, stock: 18 },
  { id: 3, name: "Matcha Latte", category: "Non-Coffee", price: 25000, stock: 12 },
  { id: 4, name: "Chocolate", category: "Non-Coffee", price: 23000, stock: 8 },
  { id: 5, name: "Nasi Goreng", category: "Main Course", price: 28000, stock: 10 },
  { id: 6, name: "Chicken Rice", category: "Main Course", price: 30000, stock: 7 },
  { id: 7, name: "French Fries", category: "Snack", price: 15000, stock: 20 },
  { id: 8, name: "Croissant", category: "Snack", price: 15000, stock: 0 },
];

const categories = [
  "Semua",
  "Coffee",
  "Non-Coffee",
  "Main Course",
  "Snack",
];

function formatPrice(price) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(price);
}

export default function ProductList() {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Semua");
  const [stockFilter, setStockFilter] = useState("Semua Stok");

  const filteredProducts = products.filter((product) => {
    const keyword = search.trim().toLowerCase();

    const matchesSearch =
      product.name.toLowerCase().includes(keyword) ||
      product.category.toLowerCase().includes(keyword);

    const matchesCategory =
      selectedCategory === "Semua" ||
      product.category === selectedCategory;

    const matchesStock =
      stockFilter === "Semua Stok" ||
      (stockFilter === "Tersedia" && product.stock > 0) ||
      (stockFilter === "Habis" && product.stock === 0);

    return matchesSearch && matchesCategory && matchesStock;
  });

  return (
    <main className="products-page">
      <header className="products-header">
        <div>
          <p className="page-label">INVENTORY</p>
          <h1>Daftar Produk</h1>
          <p className="page-description">
            Lihat produk dan cek stok barang yang tersedia.
          </p>
        </div>

        <span className="product-count">
          {filteredProducts.length} produk
        </span>
      </header>

      <section className="products-card">
        <div className="products-toolbar">
          <div className="toolbar-info">
            <h2>Semua Produk</h2>
            <p>Daftar produk yang tersedia di toko.</p>
          </div>

          <div className="products-filters">
            <input
              type="search"
              placeholder="Cari nama atau kategori..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Cari produk"
            />

            <select
              value={selectedCategory}
              onChange={(event) => setSelectedCategory(event.target.value)}
              aria-label="Filter kategori produk"
            >
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category === "Semua" ? "Semua Kategori" : category}
                </option>
              ))}
            </select>

            <select
              value={stockFilter}
              onChange={(event) => setStockFilter(event.target.value)}
              aria-label="Filter stok"
            >
              <option value="Semua Stok">Semua Stok</option>
              <option value="Tersedia">Stok Tersedia</option>
              <option value="Habis">Stok Habis</option>
            </select>
          </div>
        </div>

        <div className="table-container">
          <table className="products-table">
            <thead>
              <tr>
                <th>Nama Produk</th>
                <th>Kategori</th>
                <th>Harga</th>
                <th>Stok</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {filteredProducts.length > 0 ? (
                filteredProducts.map((product) => (
                  <tr key={product.id}>
                    <td className="product-name">{product.name}</td>
                    <td>{product.category}</td>
                    <td>{formatPrice(product.price)}</td>
                    <td>{product.stock}</td>
                    <td>
                      <span
                        className={
                          product.stock > 0
                            ? "stock-status available"
                            : "stock-status empty"
                        }
                      >
                        {product.stock > 0 ? "Tersedia" : "Habis"}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="empty-message">
                    Produk tidak ditemukan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="products-note">
          Data produk masih menggunakan data contoh.
        </p>
      </section>
    </main>
  );
}
