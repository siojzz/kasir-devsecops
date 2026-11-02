
import { useRef, useState } from "react";
import "./cashier.css";

function formatPrice(price) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(price) || 0);
}

function formatDate(date) {
  return new Date(date + "T00:00:00").toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function createIdempotencyKey() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `trx-${Date.now()}-${Math.random().toString(16).slice(2)}`
  );
}

export default function CashierPage({
  products,
  categories,
  csrfToken,
  onRefreshProducts,
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Semua");
  const [cart, setCart] = useState([]);
  const [paid, setPaid] = useState("");
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [completedTransaction, setCompletedTransaction] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");

  // Key tetap sama jika request perlu dicoba ulang.
  const idempotencyKeyRef = useRef(null);

  const categoryOptions = ["Semua", ...categories];

  const filteredProducts = products.filter((product) => {
    const matchesSearch = product.name
      .toLowerCase()
      .includes(search.trim().toLowerCase());

    const matchesCategory =
      category === "Semua" || product.category === category;

    return matchesSearch && matchesCategory;
  });

  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const totalItems = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const paidAmount = Number(paid) || 0;
  const change = paidAmount - total;
  const canCheckout =
    cart.length > 0 &&
    Number.isSafeInteger(paidAmount) &&
    paidAmount >= total;

  function resetRequestKey() {
    idempotencyKeyRef.current = null;
    setCheckoutError("");
  }

  function addToCart(product) {
    if (product.stock <= 0) return;

    const existing = cart.find((item) => item.id === product.id);

    if (existing && existing.quantity >= product.stock) return;

    resetRequestKey();

    setCart((currentCart) => {
      const currentItem = currentCart.find(
        (item) => item.id === product.id
      );

      if (currentItem) {
        return currentCart.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...currentCart, { ...product, quantity: 1 }];
    });
  }

  function updateQuantity(id, amount) {
    resetRequestKey();

    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.id === id
            ? {
                ...item,
                quantity: Math.min(
                  item.quantity + amount,
                  item.stock
                ),
              }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function removeFromCart(id) {
    resetRequestKey();
    setCart((currentCart) =>
      currentCart.filter((item) => item.id !== id)
    );
  }

  function clearCart() {
    resetRequestKey();
    setCart([]);
    setPaid("");
  }

  // Mengirim transaksi ke backend.
  async function confirmPurchase() {
    if (!canCheckout || isSubmitting) return;

    if (!csrfToken) {
      setCheckoutError("Token keamanan tidak tersedia. Silakan login ulang.");
      return;
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey();
    }

    setIsSubmitting(true);
    setCheckoutError("");

    try {
      const response = await fetch("/api/transactions", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": csrfToken,
          "Idempotency-Key": idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          items: cart.map((item) => ({
            productId: item.id,
            quantity: item.quantity,
          })),
          payment: paidAmount,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.message || "Transaksi gagal diproses."
        );
      }

      if (!result?.data) {
        throw new Error("Server tidak mengembalikan data transaksi.");
      }

      // Data struk berasal dari response backend.
      setCompletedTransaction(result.data);
      setCart([]);
      setPaid("");
      setShowConfirmation(false);
      idempotencyKeyRef.current = null;

      // Memuat ulang stok dari database setelah transaksi berhasil.
      if (onRefreshProducts) {
        try {
          await onRefreshProducts();
        } catch (error) {
          console.error("Gagal memperbarui katalog:", error);
        }
      }
    } catch (error) {
      setCheckoutError(
        error.message || "Tidak dapat menghubungi server."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  // Tampilan struk setelah transaksi berhasil.
  if (completedTransaction) {
    const transactionTotal =
      completedTransaction.total !== undefined
        ? Number(completedTransaction.total)
        : completedTransaction.items.reduce(
            (sum, item) => sum + item.price * item.quantity,
            0
          );

    const transactionChange =
      completedTransaction.change !== undefined
        ? Number(completedTransaction.change)
        : Number(completedTransaction.payment) - transactionTotal;

    return (
      <main className="cashier-page receipt-result-page">
        <div className="receipt-actions">
          <button
            type="button"
            className="receipt-back-btn"
            onClick={() => setCompletedTransaction(null)}
          >
            Kembali ke Kasir
          </button>

          <button
            type="button"
            className="receipt-print-btn"
            onClick={() => window.print()}
          >
            Cetak Struk
          </button>
        </div>

        <section className="cashier-receipt">
          <div className="receipt-heading">
            <h1>Aplikasi Kasir</h1>
            <p>Bukti Pembayaran</p>
            <span className="receipt-success">
              Transaksi Berhasil
            </span>
          </div>

          <div className="receipt-info">
            <p>
              <span>No. Transaksi</span>
              <strong>{completedTransaction.code}</strong>
            </p>

            <p>
              <span>Tanggal</span>
              <span>{formatDate(completedTransaction.date)}</span>
            </p>

            <p>
              <span>Kasir</span>
              <span>{completedTransaction.cashier}</span>
            </p>
          </div>

          <table className="receipt-table">
            <thead>
              <tr>
                <th>Produk</th>
                <th>Jumlah</th>
                <th>Subtotal</th>
              </tr>
            </thead>

            <tbody>
              {completedTransaction.items.map((item, index) => (
                <tr key={index}>
                  <td>
                    {item.name}
                    <small>{formatPrice(item.price)}</small>
                  </td>
                  <td>{item.quantity}</td>
                  <td>
                    {formatPrice(item.subtotal ?? item.price * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="receipt-summary">
            <p>
              <span>Total Belanja</span>
              <strong>{formatPrice(transactionTotal)}</strong>
            </p>

            <p>
              <span>Pembayaran Tunai</span>
              <span>{formatPrice(completedTransaction.payment)}</span>
            </p>

            <p>
              <span>Kembalian</span>
              <strong>{formatPrice(transactionChange)}</strong>
            </p>
          </div>

          <div className="receipt-footer">
            <p>Terima kasih telah berbelanja.</p>
            <span>Simpan struk ini sebagai bukti pembayaran.</span>
          </div>
        </section>

        <p className="cashier-note">
          Transaksi berhasil disimpan di database.
        </p>
      </main>
    );
  }

  return (
    <main className="cashier-page">
      <header className="cashier-header">
        <div>
          <p className="cashier-label">POINT OF SALE</p>
          <h1>Kasir</h1>
          <p>Kelola pesanan dan pembayaran pelanggan.</p>
        </div>

        <span className="cashier-count">{totalItems} item</span>
      </header>

      <div className="cashier-layout">
        <section className="cashier-products">
          <div className="cashier-section-header">
            <div>
              <h2>Pilih Produk</h2>
              <p>Tambahkan produk ke keranjang.</p>
            </div>
          </div>

          <div className="cashier-filters">
            <input
              type="search"
              placeholder="Cari produk..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {categoryOptions.map((item) => (
                <option key={item} value={item}>
                  {item === "Semua" ? "Semua Kategori" : item}
                </option>
              ))}
            </select>
          </div>

          <div className="cashier-product-grid">
            {filteredProducts.map((product) => {
              const cartItem = cart.find(
                (item) => item.id === product.id
              );

              const availableStock =
                product.stock - (cartItem?.quantity || 0);

              return (
                <article
                  className="cashier-product-card"
                  key={product.id}
                >
                  <div>
                    <span className="cashier-product-category">
                      {product.category}
                    </span>

                    <h3>{product.name}</h3>

                    <p className="cashier-product-price">
                      {formatPrice(product.price)}
                    </p>

                    <p className="cashier-product-stock">
                      Stok: {availableStock}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={availableStock <= 0}
                    onClick={() => addToCart(product)}
                  >
                    {availableStock <= 0 ? "Stok Habis" : "+ Tambah"}
                  </button>
                </article>
              );
            })}

            {filteredProducts.length === 0 && (
              <p className="cashier-empty">
                Produk tidak ditemukan.
              </p>
            )}
          </div>
        </section>

        <aside className="cashier-order">
          <div className="cashier-section-header">
            <div>
              <h2>Keranjang</h2>
              <p>{totalItems} produk dipilih</p>
            </div>

            <button
              type="button"
              className="clear-cart"
              disabled={cart.length === 0 || isSubmitting}
              onClick={clearCart}
            >
              Kosongkan
            </button>
          </div>

          <div className="cart-items">
            {cart.length === 0 ? (
              <div className="cart-empty">
                Keranjang masih kosong.
                <p>Pilih produk untuk memulai transaksi.</p>
              </div>
            ) : (
              cart.map((item) => (
                <div className="cart-item" key={item.id}>
                  <div className="cart-item-info">
                    <strong>{item.name}</strong>
                    <span>{formatPrice(item.price)}</span>
                  </div>

                  <div className="cart-item-actions">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => updateQuantity(item.id, -1)}
                    >
                      −
                    </button>

                    <span>{item.quantity}</span>

                    <button
                      type="button"
                      disabled={
                        isSubmitting || item.quantity >= item.stock
                      }
                      onClick={() => updateQuantity(item.id, 1)}
                    >
                      +
                    </button>

                    <button
                      type="button"
                      className="remove-item"
                      disabled={isSubmitting}
                      onClick={() => removeFromCart(item.id)}
                    >
                      Hapus
                    </button>
                  </div>

                  <strong className="cart-subtotal">
                    {formatPrice(item.price * item.quantity)}
                  </strong>
                </div>
              ))
            )}
          </div>

          <div className="cashier-payment">
            <div className="payment-total">
              <span>Total Belanja</span>
              <strong>{formatPrice(total)}</strong>
            </div>

            <label htmlFor="cash-paid">Pembayaran Tunai</label>

            <input
              id="cash-paid"
              type="number"
              min="0"
              step="1"
              placeholder="Masukkan nominal pembayaran"
              value={paid}
              disabled={cart.length === 0 || isSubmitting}
              onChange={(event) => {
                resetRequestKey();
                setPaid(event.target.value);
              }}
            />

            <div className="payment-change">
              <span>Kembalian</span>
              <strong>{formatPrice(Math.max(change, 0))}</strong>
            </div>

            {cart.length > 0 && paidAmount > 0 && (
              <p
                className={
                  canCheckout
                    ? "payment-sufficient"
                    : "payment-insufficient"
                }
              >
                {canCheckout
                  ? "Nominal pembayaran mencukupi."
                  : !Number.isSafeInteger(paidAmount)
                    ? "Nominal pembayaran harus berupa bilangan bulat."
                    : `Uang pembayaran kurang ${formatPrice(-change)}`}
              </p>
            )}

            {checkoutError && (
              <p className="payment-insufficient" role="alert">
                {checkoutError}
              </p>
            )}

            <button
              type="button"
              className="cashier-checkout-btn"
              disabled={!canCheckout || isSubmitting}
              onClick={() => setShowConfirmation(true)}
            >
              Proses Pembayaran
            </button>
          </div>
        </aside>
      </div>

      {showConfirmation && (
        <div className="purchase-confirm-overlay">
          <section
            className="purchase-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirmation-title"
          >
            <h2 id="confirmation-title">Konfirmasi Pembelian</h2>
            <p>Pastikan pesanan dan pembayaran sudah benar.</p>

            <div className="confirmation-items">
              {cart.map((item) => (
                <p key={item.id}>
                  <span>
                    {item.name} × {item.quantity}
                  </span>
                  <strong>
                    {formatPrice(item.price * item.quantity)}
                  </strong>
                </p>
              ))}
            </div>

            <div className="confirmation-summary">
              <p>
                <span>Total Belanja</span>
                <strong>{formatPrice(total)}</strong>
              </p>

              <p>
                <span>Pembayaran</span>
                <span>{formatPrice(paidAmount)}</span>
              </p>

              <p>
                <span>Kembalian</span>
                <strong>{formatPrice(change)}</strong>
              </p>
            </div>

            {checkoutError && (
              <p className="payment-insufficient" role="alert">
                {checkoutError}
              </p>
            )}

            <div className="confirmation-actions">
              <button
                type="button"
                className="confirmation-cancel"
                disabled={isSubmitting}
                onClick={() => setShowConfirmation(false)}
              >
                Kembali
              </button>

              <button
                type="button"
                className="confirmation-submit"
                disabled={isSubmitting || !canCheckout}
                onClick={confirmPurchase}
              >
                {isSubmitting
                  ? "Menyimpan Transaksi..."
                  : "Konfirmasi Pembelian"}
              </button>
            </div>
          </section>
        </div>
      )}

      <p className="cashier-note">
        Data produk berasal dari database. Transaksi akan disimpan ke server.
      </p>
    </main>
  );
}
