import { useState } from "react";
import {
  transactions as sampleTransactions,
  getTransactionTotal,
} from "../data/transactions.js";
import "./transactionHistory.css";

function formatPrice(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

export default function TransactionHistory({
  role = "KASIR",
  cashierId = 2,
  transactions: transactionData = sampleTransactions,
}) {
  const [search, setSearch] = useState("");
  const [date, setDate] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  const allowedTransactions = transactionData.filter(
    (transaction) =>
      role === "ADMIN" || transaction.cashierId === cashierId
  );

  const filteredTransactions = allowedTransactions.filter(
    (transaction) => {
      const matchesSearch = transaction.code
        .toLowerCase()
        .includes(search.trim().toLowerCase());

      const matchesDate = !date || transaction.date === date;

      return matchesSearch && matchesDate;
    }
  );

  const selectedTransaction = filteredTransactions.find(
    (transaction) => transaction.id === selectedId
  );

  function resetFilter() {
    setSearch("");
    setDate("");
    setSelectedId(null);
  }

  return (
    <main className="history-page">
      <div className="history-header">
        <div>
          <p className="history-label">TRANSAKSI</p>
          <h1>Riwayat Transaksi</h1>
          <p>Lihat riwayat penjualan dan detail transaksi.</p>
        </div>

        <span className="history-count">
          {filteredTransactions.length} transaksi
        </span>
      </div>

      <section className="history-card">
        <div className="history-toolbar">
          <div>
            <h2>Daftar Transaksi</h2>
            <p>Data transaksi yang tercatat.</p>
          </div>

          <div className="history-filters">
            <input
              type="search"
              placeholder="Cari nomor transaksi..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              aria-label="Cari nomor transaksi"
            />

            <input
              type="date"
              value={date}
              onChange={(event) =>
                setDate(event.target.value)
              }
              aria-label="Filter tanggal transaksi"
            />

            <button
              type="button"
              onClick={resetFilter}
            >
              Reset
            </button>
          </div>
        </div>

        <div className="history-table-container">
          <table className="history-table">
            <thead>
              <tr>
                <th>No. Transaksi</th>
                <th>Tanggal</th>
                <th>Kasir</th>
                <th>Total</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {filteredTransactions.length > 0 ? (
                filteredTransactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className="history-code">
                      {transaction.code}
                    </td>

                    <td>{transaction.date}</td>

                    <td>{transaction.cashier}</td>

                    <td>
                      {formatPrice(
                        getTransactionTotal(transaction)
                      )}
                    </td>

                    <td>
                      <button
                        type="button"
                        className="history-detail-btn"
                        onClick={() =>
                          setSelectedId(transaction.id)
                        }
                      >
                        Lihat Detail
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="5"
                    className="history-empty"
                  >
                    Transaksi tidak ditemukan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedTransaction && (
        <section className="history-detail-card">
          <div className="history-detail-header">
            <h2>Detail Transaksi</h2>

            <button
              type="button"
              onClick={() => setSelectedId(null)}
            >
              Tutup
            </button>
          </div>

          <div className="history-receipt">
            <h2>Struk Transaksi</h2>
            <p>Contoh struk - belum terhubung database</p>

            <div className="history-receipt-info">
              <p>
                No. Transaksi: {selectedTransaction.code}
              </p>

              <p>
                Tanggal: {selectedTransaction.date}
              </p>

              <p>
                Kasir: {selectedTransaction.cashier}
              </p>
            </div>

            <table className="history-detail-table">
              <thead>
                <tr>
                  <th>Produk</th>
                  <th>Jumlah</th>
                  <th>Harga</th>
                  <th>Subtotal</th>
                </tr>
              </thead>

              <tbody>
                {selectedTransaction.items.map(
                  (item, index) => (
                    <tr key={index}>
                      <td>{item.name}</td>

                      <td>{item.quantity}</td>

                      <td>
                        {formatPrice(item.price)}
                      </td>

                      <td>
                        {formatPrice(
                          item.price * item.quantity
                        )}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>

            <div className="history-summary">
              <p>
                <span>Total</span>
                <strong>
                  {formatPrice(
                    getTransactionTotal(selectedTransaction)
                  )}
                </strong>
              </p>

              <p>
                <span>Pembayaran</span>
                <span>
                  {formatPrice(
                    selectedTransaction.payment
                  )}
                </span>
              </p>

              <p>
                <span>Kembalian</span>
                <span>
                  {formatPrice(
                    selectedTransaction.payment -
                      getTransactionTotal(
                        selectedTransaction
                      )
                  )}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            className="history-print-btn"
            onClick={() => window.print()}
          >
            Cetak Struk
          </button>
        </section>
      )}
    </main>
  );
}
