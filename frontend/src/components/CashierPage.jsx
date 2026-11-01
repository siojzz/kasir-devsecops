import { useState } from "react";
import "./cashier.css";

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
    month: "long",
    year: "numeric",
  });
}

export default function CashierPage({
  products,
  categories,
  onCreateTransaction,
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Semua");
  const [cart, setCart] = useState([]);
  const [paid, setPaid] = useState("");
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [completedTransaction, setCompletedTransaction] = useState(null);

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
  const canCheckout = cart.length > 0 && paidAmount >= total;

  function addToCart(product) {
    setCart((currentCart) => {
      const existing = currentCart.find(
        (item) => item.id === product.id
      );

      if (existing) {
        if (existing.quantity >= product.stock) {
          return currentCart;
        }

        return currentCart.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      if (product.stock <= 0) return currentCart;

      return [...currentCart, { ...product, quantity: 1 }];
    });
  }

  function updateQuantity(id, amount) {
    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.id === id
            ? { ...item, quantity: item.quantity + amount }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  }

  function removeFromCart(id) {
    setCart((currentCart) =>
      currentCart.filter((item) => item.id !== id)
    );
  }

  function confirmPurchase() {
    if (!canCheckout || !onCreateTransaction) return;

    const transaction = onCreateTransaction({
     items: cart.map((item) => ({
  productId: item.id,
  name: item.name,
  quantity: item.quantity,
  price: item.price,
})),
      payment: paidAmount,
    });

    setCompletedTransaction(transaction);
    setCart([]);
    setPaid("");
    setShowConfirmation(false);
  }

  if (completedTransaction) {
    const transactionTotal = completedTransaction.items.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );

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
                    {formatPrice(item.price * item.quantity)}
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
              <strong>
                {formatPrice(completedTransaction.payment - transactionTotal)}
              </strong>
            </p>
          </div>

          <div className="receipt-footer">
            <p>Terima kasih telah berbelanja.</p>
            <span>Simpan struk ini sebagai bukti pembayaran.</span>
          </div>
        </section>

        <p className="cashier-note">
          Transaksi ini masih disimpan sementara di frontend.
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
              disabled={cart.length === 0}
              onClick={() => {
                setCart([]);
                setPaid("");
              }}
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
                      onClick={() => updateQuantity(item.id, -1)}
                    >
                      −
                    </button>

                    <span>{item.quantity}</span>

                    <button
                      type="button"
                      disabled={item.quantity >= item.stock}
                      onClick={() => updateQuantity(item.id, 1)}
                    >
                      +
                    </button>

                    <button
                      type="button"
                      className="remove-item"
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
              disabled={cart.length === 0}
              onChange={(event) => setPaid(event.target.value)}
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
                  : `Uang pembayaran kurang ${formatPrice(-change)}`}
              </p>
            )}

            <button
              type="button"
              className="cashier-checkout-btn"
              disabled={!canCheckout}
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

            <div className="confirmation-actions">
              <button
                type="button"
                className="confirmation-cancel"
                onClick={() => setShowConfirmation(false)}
              >
                Kembali
              </button>

              <button
                type="button"
                className="confirmation-submit"
                onClick={confirmPurchase}
              >
                Konfirmasi Pembelian
              </button>
            </div>
          </section>
        </div>
      )}

      <p className="cashier-note">
        Data produk dan transaksi masih menggunakan data contoh.
      </p>
    </main>
  );
}
