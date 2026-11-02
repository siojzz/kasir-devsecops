
import { useState } from "react";
import "./ProductManagement.css";

function formatPrice(price) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(price) || 0);
}

function formatDate(date) {
  if (!date) return "-";

  return new Date(date + "T00:00:00").toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function ProductManagement({
  products,
  categories,
  categoryRecords,
  csrfToken,
  stockMovements,
  onStockChange,
  onRefreshProducts,
}) {
  const [editingId, setEditingId] = useState(null);
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    category: categories[0] || "",
    price: "",
    stock: "0",
    reason: "",
  });

  // Request API dengan session dan CSRF token.
  async function sendRequest(url, method, body) {
    const headers = {};

    if (method !== "GET") {
      headers["x-csrf-token"] = csrfToken;
    }

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const result =
      response.status === 204
        ? null
        : await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        result?.message || "Permintaan gagal diproses."
      );
    }

    return result;
  }

  function resetForm() {
    setEditingId(null);
    setForm({
      name: "",
      category: categories[0] || "",
      price: "",
      stock: "0",
      reason: "",
    });
  }

  // Menambah atau memperbarui produk.
  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const name = form.name.trim();
    const price = Number(form.price);
    const stock = Number(form.stock);

    const selectedCategory = categoryRecords.find(
      (item) => item.name === form.category
    );

    if (!name) {
      setError("Nama produk wajib diisi.");
      return;
    }

    if (!selectedCategory) {
      setError("Silakan pilih kategori yang tersedia.");
      return;
    }

    if (
      !form.price.trim() ||
      !Number.isSafeInteger(price) ||
      price <= 0
    ) {
      setError("Harga harus berupa bilangan bulat lebih dari 0.");
      return;
    }

    if (
      !form.stock.trim() ||
      !Number.isSafeInteger(stock) ||
      stock < 0
    ) {
      setError("Stok harus berupa bilangan bulat dan tidak boleh negatif.");
      return;
    }

    const existingProduct = products.find(
      (product) => Number(product.id) === Number(editingId)
    );

    const previousStock = existingProduct
      ? Number(existingProduct.stock)
      : 0;

    const stockChange = stock - previousStock;

    if (stockChange !== 0 && !form.reason.trim()) {
      setError("Alasan perubahan stok wajib diisi.");
      return;
    }

    if (!existingProduct && stock > 0 && !form.reason.trim()) {
      setError("Alasan stok awal wajib diisi.");
      return;
    }

    if (!csrfToken) {
      setError("Token keamanan tidak tersedia. Silakan login ulang.");
      return;
    }

    setSaving(true);

    let productDetailsSaved = false;

    try {
      let productId;

      if (existingProduct) {
        // Mengubah nama, kategori, dan harga.
        const result = await sendRequest(
          `/api/products/${existingProduct.id}`,
          "PATCH",
          {
            name,
            category_id: Number(selectedCategory.id),
            price,
          }
        );

        productId = result.data.id;
        productDetailsSaved = true;
      } else {
        // Produk baru dibuat dengan stok awal 0.
        const result = await sendRequest(
          "/api/products",
          "POST",
          {
            name,
            category_id: Number(selectedCategory.id),
            price,
          }
        );

        productId = result.data.id;
        productDetailsSaved = true;
      }

      // Stok dikelola melalui endpoint terpisah agar tercatat alasannya.
      if (stockChange !== 0) {
        try {
          const stockResult = await sendRequest(
            `/api/products/${productId}/stock`,
            "PATCH",
            {
              quantity_change: stockChange,
              reason: form.reason.trim(),
            }
          );

          const movement = stockResult.data.movement;

          if (onStockChange) {
            onStockChange({
              productId: Number(productId),
              productName: name,
              previousStock: Number(movement.stock_before),
              newStock: Number(stockResult.data.product.stock),
              reason: movement.reason,
            });
          }
        } catch (stockError) {
          await onRefreshProducts().catch(() => {});

          throw new Error(
            `Data produk sudah disimpan, tetapi perubahan stok gagal: ${stockError.message}`
          );
        }
      }

      await onRefreshProducts();

      resetForm();
      setSuccess(
        existingProduct
          ? "Produk berhasil diperbarui."
          : "Produk berhasil ditambahkan."
      );
    } catch (err) {
      setError(err.message || "Produk gagal disimpan.");

      if (productDetailsSaved) {
        await onRefreshProducts().catch(() => {});
      }
    } finally {
      setSaving(false);
    }
  }

  // Mengisi form ketika tombol Edit dipilih.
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
    setSuccess("");
  }

  // Menambah kategori ke database.
  async function handleAddCategory(event) {
    event.preventDefault();

    const name = newCategory.trim();

    if (!name) {
      setError("Nama kategori wajib diisi.");
      return;
    }

    if (categories.some(
      (category) => category.toLowerCase() === name.toLowerCase()
    )) {
      setError("Kategori tersebut sudah tersedia.");
      return;
    }

    if (!csrfToken) {
      setError("Token keamanan tidak tersedia. Silakan login ulang.");
      return;
    }

    setError("");
    setSuccess("");
    setSaving(true);

    try {
      await sendRequest("/api/categories", "POST", { name });
      await onRefreshProducts();

      setForm((current) => ({
        ...current,
        category: name,
      }));

      setNewCategory("");
      setSuccess("Kategori berhasil ditambahkan.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Menghapus kategori dari database.
  async function handleRemoveCategory(category) {
    setError("");
    setSuccess("");

    const isUsed = products.some(
      (product) => product.category === category
    );

    if (isUsed) {
      setError(
        "Kategori tidak bisa dihapus karena masih digunakan produk."
      );
      return;
    }

    const record = categoryRecords.find(
      (item) => item.name === category
    );

    if (!record) {
      setError("Kategori tidak ditemukan.");
      return;
    }

    if (!csrfToken) {
      setError("Token keamanan tidak tersedia. Silakan login ulang.");
      return;
    }

    setSaving(true);

    try {
      await sendRequest(
        `/api/categories/${record.id}`,
        "DELETE"
      );

      await onRefreshProducts();

      if (form.category === category) {
        const nextCategory = categoryRecords.find(
          (item) => item.id !== record.id
        );

        setForm((current) => ({
          ...current,
          category: nextCategory?.name || "",
        }));
      }

      setSuccess("Kategori berhasil dihapus.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function cancelEdit() {
    resetForm();
    setError("");
    setSuccess("");
  }

  return (
    <div className="product-management">
      <header className="product-management-header">
        <div>
          <p className="product-management-label">
            INVENTORY MANAGEMENT
          </p>
          <h1>Produk dan Stok</h1>
          <p>Kelola informasi produk dan perubahan stok.</p>
        </div>

        <span>{products.length} produk</span>
      </header>

      {/* Form produk */}
      <section className="product-management-section">
        <div className="product-management-title">
          <h2>{editingId ? "Edit Produk" : "Tambah Produk"}</h2>
          <p>Masukkan informasi produk yang ingin dikelola.</p>
        </div>

        <form
          className="product-management-form"
          onSubmit={handleSubmit}
        >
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
                disabled={saving}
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
                disabled={saving}
              >
                <option value="">Pilih kategori</option>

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
                disabled={saving}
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
                disabled={saving}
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
                disabled={saving}
              />

              <small>
                Wajib diisi saat menambah produk dengan stok awal
                atau mengubah stok.
              </small>
            </div>
          </div>

          {error && (
            <p className="product-form-error" role="alert">
              {error}
            </p>
          )}

          {success && (
            <p role="status">
              {success}
            </p>
          )}

          <div className="product-form-actions">
            {editingId && (
              <button
                type="button"
                className="product-cancel-button"
                onClick={cancelEdit}
                disabled={saving}
              >
                Batal
              </button>
            )}

            <button
              type="submit"
              className="product-save-button"
              disabled={saving}
            >
              {saving
                ? "Menyimpan..."
                : editingId
                  ? "Simpan Perubahan"
                  : "Tambah Produk"}
            </button>
          </div>
        </form>
      </section>

      {/* Pengelolaan kategori */}
      <section className="product-management-section">
        <div className="product-management-title">
          <h2>Kategori Produk</h2>
          <p>
            Tambahkan kategori atau hapus kategori yang belum digunakan.
          </p>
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
            disabled={saving}
          />

          <button
            type="submit"
            className="product-save-button"
            disabled={saving}
          >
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
                  disabled={used || saving}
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

      {/* Daftar produk */}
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
                        disabled={saving}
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

      {/* Riwayat perubahan stok sesi saat ini */}
      <section className="product-management-section">
        <div className="product-management-title">
          <h2>Riwayat Perubahan Stok</h2>
          <p>
            Catatan penambahan dan pengurangan stok produk.
          </p>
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
                    Belum ada perubahan stok dalam sesi ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p>
          Perubahan stok disimpan di database. Daftar di atas
          menampilkan perubahan yang dilakukan selama sesi aplikasi.
        </p>
      </section>
    </div>
  );
}
