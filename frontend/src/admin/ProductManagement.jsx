
import { useState } from "react";
import "./ProductManagement.css";

function formatPrice(price) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(price);
}

function formatDate(date) {
  return new Date(date + "T00:00:00").toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function ProductManagement({
  products,
  setProducts,
  categories,
  setCategories,
  stockMovements,
  onStockChange,
}) {
  const [editingId, setEditingId] = useState(null);
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState("");

  const emptyForm = {
    name: "",
    category: categories[0] || "",
    price: "",
    stock: "0",
    reason: "",
  };

  const [form, setForm] = useState(emptyForm);

  function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const name = form.name.trim();
    const price = Number(form.price);
    const stock = Number(form.stock);

    if (!name) {
      setError("Nama produk wajib diisi.");
      return;
    }

    if (!categories.includes(form.category)) {
      setError("Silakan pilih kategori yang tersedia.");
      return;
    }

    if (!Number.isFinite(price) || price <= 0) {
      setError("Harga harus lebih dari 0.");
      return;
    }

    if (!Number.isInteger(stock) || stock < 0) {
      setError("Stok harus berupa bilangan bulat dan tidak boleh negatif.");
      return;
    }

    const existingProduct = products.find(
      (product) => product.id === editingId
    );

    const stockChanged =
      existingProduct && existingProduct.stock !== stock;

    if ((stockChanged || (!existingProduct && stock > 0)) && !form.reason.trim()) {
      setError("Alasan perubahan stok wajib diisi.");
      return;
    }

    if (existingProduct) {
      setProducts((current) =>
        current.map((product) =>
          product.id === editingId
            ? { ...product, name, category: form.category, price, stock }
            : product
        )
      );

      if (stockChanged) {
        onStockChange({
          productId: editingId,
          productName: name,
          previousStock: existingProduct.stock,
          newStock: stock,
          reason: form.reason.trim(),
        });
      }
    } else {
      const id =
        Math.max(0, ...products.map((product) => product.id)) + 1;

      const newProduct = {
        id,
        name,
        category: form.category,
        price,
        stock,
      };

      setProducts((current) => [...current, newProduct]);

      if (stock > 0) {
        onStockChange({
          productId: id,
          productName: name,
          previousStock: 0,
          newStock: stock,
          reason: form.reason.trim(),
        });
      }
    }

    setEditingId(null);
    setForm({
      ...emptyForm,
      category: categories[0] || "",
    });
  }

  function handleEdit(product) {
    setEditingId(product.id);
    setForm({
      name: product.name,
      category: product.category,
      price: String(product.price),
      stock: String(product.stock),
      reason: "",
    });
    setError("");
  }

  function handleAddCategory(event) {
    event.preventDefault();

    const name = newCategory.trim();

    if (!name) return;

    const exists = categories.some(
      (category) => category.toLowerCase() === name.toLowerCase()
    );

    if (exists) {
      setError("Kategori tersebut sudah tersedia.");
      return;
    }

    setCategories((current) => [...current, name]);
    setForm((current) => ({ ...current, category: name }));
    setNewCategory("");
    setError("");
  }

  function handleRemoveCategory(category) {
    const isUsed = products.some(
      (product) => product.category === category
    );

    if (isUsed) {
      setError("Kategori tidak bisa dihapus karena masih digunakan produk.");
      return;
    }

    setCategories((current) =>
      current.filter((item) => item !== category)
    );

    if (form.category === category) {
      setForm((current) => ({
        ...current,
        category: categories.find((item) => item !== category) || "",
      }));
    }

    setError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setForm({
      ...emptyForm,
      category: categories[0] || "",
    });
    setError("");
  }

  return (
    <div className="product-management">
      <header className="product-management-header">
        <div>
          <p className="product-management-label">INVENTORY MANAGEMENT</p>
          <h1>Produk dan Stok</h1>
          <p>Kelola informasi produk dan perubahan stok.</p>
        </div>

        <span>{products.length} produk</span>
      </header>

      <section className="product-management-section">
        <div className="product-management-title">
          <h2>{editingId ? "Edit Produk" : "Tambah Produk"}</h2>
          <p>Masukkan informasi produk yang ingin dikelola.</p>
        </div>

        <form className="product-management-form" onSubmit={handleSubmit}>
          <div className="product-form-grid">
            <div className="product-form-group">
              <label htmlFor="product-name">Nama Produk</label>
              <input
                id="product-name"
                type="text"
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                placeholder="Masukkan nama produk"
                required
              />
            </div>

            <div className="product-form-group">
              <label htmlFor="product-category">Kategori</label>
              <select
                id="product-category"
                value={form.category}
                onChange={(event) =>
                  setForm({ ...form, category: event.target.value })
                }
                required
              >
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div className="product-form-group">
              <label htmlFor="product-price">Harga (Rp)</label>
              <input
                id="product-price"
                type="number"
                min="1"
                step="1"
                value={form.price}
                onChange={(event) =>
                  setForm({ ...form, price: event.target.value })
                }
                placeholder="Contoh: 18000"
                required
              />
            </div>

            <div className="product-form-group">
              <label htmlFor="product-stock">Stok</label>
              <input
                id="product-stock"
                type="number"
                min="0"
                step="1"
                value={form.stock}
                onChange={(event) =>
                  setForm({ ...form, stock: event.target.value })
                }
                required
              />
            </div>

            <div className="product-form-group product-reason-group">
              <label htmlFor="product-reason">
                Alasan perubahan stok
              </label>
              <input
                id="product-reason"
                type="text"
                value={form.reason}
                onChange={(event) =>
                  setForm({ ...form, reason: event.target.value })
                }
                placeholder="Contoh: Restock dari pemasok"
              />
              <small>
                Wajib diisi saat menambah produk dengan stok awal atau mengubah stok.
              </small>
            </div>
          </div>

          {error && (
            <p className="product-form-error" role="alert">
              {error}
            </p>
          )}

          <div className="product-form-actions">
            {editingId && (
              <button
                type="button"
                className="product-cancel-button"
                onClick={cancelEdit}
              >
                Batal
              </button>
            )}

            <button type="submit" className="product-save-button">
              {editingId ? "Simpan Perubahan" : "Tambah Produk"}
            </button>
          </div>
        </form>
      </section>

      <section className="product-management-section">
        <div className="product-management-title">
          <h2>Kategori Produk</h2>
          <p>Tambahkan kategori atau hapus kategori yang belum digunakan.</p>
        </div>

        <form
          className="category-management-form"
          onSubmit={handleAddCategory}
        >
          <input
            type="text"
            value={newCategory}
            onChange={(event) => setNewCategory(event.target.value)}
            placeholder="Nama kategori baru"
            aria-label="Nama kategori baru"
          />
          <button type="submit" className="product-save-button">
            Tambah Kategori
          </button>
        </form>

        <div className="category-list">
          {categories.map((category) => {
            const used = products.some(
              (product) => product.category === category
            );

            return (
              <div className="category-item" key={category}>
                <span>{category}</span>
                <button
                  type="button"
                  disabled={used}
                  title={
                    used
                      ? "Kategori masih digunakan oleh produk"
                      : "Hapus kategori"
                  }
                  onClick={() => handleRemoveCategory(category)}
                >
                  Hapus
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="product-management-section">
        <div className="product-management-title">
          <h2>Daftar Produk</h2>
          <p>Produk yang tersedia dalam aplikasi kasir.</p>
        </div>

        <div className="product-management-table-wrapper">
          <table className="product-management-table">
            <thead>
              <tr>
                <th>Nama Produk</th>
                <th>Kategori</th>
                <th>Harga</th>
                <th>Stok</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {products.length > 0 ? (
                products.map((product) => (
                  <tr key={product.id}>
                    <td>{product.name}</td>
                    <td>{product.category}</td>
                    <td>{formatPrice(product.price)}</td>
                    <td>{product.stock}</td>
                    <td>
                      <span
                        className={
                          product.stock > 0
                            ? "product-stock-available"
                            : "product-stock-empty"
                        }
                      >
                        {product.stock > 0 ? "Tersedia" : "Habis"}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="product-edit-button"
                        onClick={() => handleEdit(product)}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="product-table-empty">
                    Belum ada produk.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="product-management-section">
        <div className="product-management-title">
          <h2>Riwayat Perubahan Stok</h2>
          <p>Catatan penambahan dan pengurangan stok produk.</p>
        </div>

        <div className="product-management-table-wrapper">
          <table className="product-management-table">
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Produk</th>
                <th>Jenis</th>
                <th>Perubahan</th>
                <th>Stok Akhir</th>
                <th>Alasan</th>
              </tr>
            </thead>

            <tbody>
              {stockMovements.length > 0 ? (
                stockMovements.map((movement) => (
                  <tr key={movement.id}>
                    <td>{formatDate(movement.date)}</td>
                    <td>{movement.productName}</td>
                    <td>{movement.type}</td>
                    <td>{movement.quantity}</td>
                    <td>{movement.newStock}</td>
                    <td>{movement.reason}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="6" className="product-table-empty">
                    Belum ada perubahan stok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
