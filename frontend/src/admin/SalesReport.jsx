
import { useState } from "react";
import {
  transactions,
  getTransactionTotal,
} from "../data/transactions.js";
import "./SalesReport.css";

function formatRupiah(amount) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function SalesReport() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const invalidRange =
    startDate && endDate && startDate > endDate;

  const filteredTransactions = invalidRange
    ? []
    : transactions.filter((transaction) => {
        const matchesStart =
          !startDate || transaction.date >= startDate;

        const matchesEnd =
          !endDate || transaction.date <= endDate;

        return matchesStart && matchesEnd;
      });

  const totalSales = filteredTransactions.reduce(
    (total, transaction) =>
      total + getTransactionTotal(transaction),
    0
  );

  const totalTransactions = filteredTransactions.length;

  const totalUnits = filteredTransactions.reduce(
    (total, transaction) =>
      total +
      transaction.items.reduce(
        (sum, item) => sum + item.quantity,
        0
      ),
    0
  );

  function resetFilter() {
    setStartDate("");
    setEndDate("");
  }

  return (
    <section className="sales-report">
      <header className="sales-report-header">
        <h1>Laporan Penjualan</h1>
        <p>
          Ringkasan penjualan berdasarkan periode transaksi.
        </p>
      </header>

      <div className="sales-report-content">
        <div className="sales-report-filter">
          <div className="sales-report-field">
            <label htmlFor="report-start-date">
              Tanggal Mulai
            </label>
            <input
              id="report-start-date"
              type="date"
              value={startDate}
              onChange={(event) =>
                setStartDate(event.target.value)
              }
            />
          </div>

          <div className="sales-report-field">
            <label htmlFor="report-end-date">
              Tanggal Akhir
            </label>
            <input
              id="report-end-date"
              type="date"
              value={endDate}
              onChange={(event) =>
                setEndDate(event.target.value)
              }
            />
          </div>

          <button
            type="button"
            className="sales-report-reset"
            onClick={resetFilter}
          >
            Reset
          </button>
        </div>

        {invalidRange && (
          <p className="sales-report-error" role="alert">
            Tanggal akhir tidak boleh lebih awal dari
            tanggal mulai.
          </p>
        )}

        <div className="sales-report-summary">
          <div>
            <span>Total Penjualan</span>
            <strong>{formatRupiah(totalSales)}</strong>
          </div>

          <div>
            <span>Jumlah Transaksi</span>
            <strong>{totalTransactions}</strong>
          </div>

          <div>
            <span>Unit Terjual</span>
            <strong>{totalUnits}</strong>
          </div>
        </div>

        <div className="sales-report-table-heading">
          <h2>Rincian Penjualan</h2>
          <p>
            {totalTransactions} transaksi pada periode
            yang dipilih
          </p>
        </div>

        <div className="sales-report-table-wrap">
          <table className="sales-report-table">
            <thead>
              <tr>
                <th>No. Transaksi</th>
                <th>Tanggal</th>
                <th>Kasir</th>
                <th>Unit</th>
                <th>Total</th>
              </tr>
            </thead>

            <tbody>
              {filteredTransactions.length > 0 ? (
                filteredTransactions.map((transaction) => {
                  const units = transaction.items.reduce(
                    (sum, item) => sum + item.quantity,
                    0
                  );

                  return (
                    <tr key={transaction.id}>
                      <td>{transaction.code}</td>
                      <td>{transaction.date}</td>
                      <td>{transaction.cashier}</td>
                      <td>{units}</td>
                      <td>
                        {formatRupiah(
                          getTransactionTotal(transaction)
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan="5"
                    className="sales-report-empty"
                  >
                    {invalidRange
                      ? "Perbaiki rentang tanggal."
                      : "Tidak ada transaksi pada periode ini."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="sales-report-note">
        Data laporan masih berupa contoh dan belum
        terhubung ke database.
      </p>
    </section>
  );
}
