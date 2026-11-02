import { useEffect, useState } from 'react'
import { apiRequest } from '../api/request.js'
import './transactionHistory.css'

const money = (amount) => new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
}).format(Number(amount))

export default function TransactionHistoryLive({ role = 'KASIR' }) {
  const [search, setSearch] = useState('')
  const [date, setDate] = useState('')
  const [transactions, setTransactions] = useState([])
  const [selectedTransaction, setSelectedTransaction] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const delay = setTimeout(async () => {
      try {
        setLoading(true)
        setError('')
        const params = new URLSearchParams()
        if (search.trim()) params.set('search', search.trim())
        if (date) params.set('date', date)
        const suffix = params.size ? `?${params.toString()}` : ''
        const result = await apiRequest(`/api/transactions${suffix}`, { signal: controller.signal })
        if (!controller.signal.aborted) setTransactions(result.transactions)
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 250)
    setSelectedTransaction(null)
    return () => { controller.abort(); clearTimeout(delay) }
  }, [search, date])

  async function openDetail(id) {
    setLoadingDetail(true)
    setError('')
    setSelectedTransaction(null)
    try {
      const result = await apiRequest(`/api/transactions/${id}`)
      setSelectedTransaction(result.transaction)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingDetail(false)
    }
  }

  function resetFilter() {
    setSearch('')
    setDate('')
    setSelectedTransaction(null)
  }

  return (
    <main className="history-page">
      <div className="history-header">
        <div><p className="history-label">TRANSAKSI</p><h1>Riwayat Transaksi</h1>
          <p>{role === 'ADMIN' ? 'Seluruh riwayat transaksi.' : 'Hanya transaksi milik akun Kasir yang login.'}</p></div>
        <span className="history-count">{transactions.length} transaksi</span>
      </div>
      <section className="history-card">
        <div className="history-toolbar">
          <div><h2>Daftar Transaksi</h2><p>Data penjualan yang tersimpan di PostgreSQL (maksimal 200).</p></div>
          <div className="history-filters">
            <input type="search" placeholder="Cari nomor transaksi..." aria-label="Cari nomor transaksi"
              value={search} onChange={(event) => setSearch(event.target.value)} />
            <input type="date" aria-label="Filter tanggal transaksi" value={date}
              onChange={(event) => setDate(event.target.value)} />
            <button type="button" onClick={resetFilter}>Reset</button>
          </div>
        </div>
        {error && <p className="history-error" role="alert">{error}</p>}
        <div className="history-table-container">
          <table className="history-table">
            <thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Kasir</th><th>Total</th><th>Aksi</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="5">Memuat riwayat...</td></tr> : transactions.length === 0 ? (
                <tr><td colSpan="5" className="history-empty">Transaksi tidak ditemukan.</td></tr>
              ) : transactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td className="history-code">{transaction.code}</td>
                  <td>{transaction.date}</td><td>{transaction.cashier}</td>
                  <td>{money(transaction.total)}</td>
                  <td><button type="button" className="history-detail-btn" disabled={loadingDetail}
                    onClick={() => openDetail(transaction.id)}>Lihat Detail</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {loadingDetail && <p>Memuat detail transaksi...</p>}
      {selectedTransaction && (
        <section className="history-detail-card">
          <div className="history-detail-header"><h2>Detail Transaksi</h2>
            <button type="button" onClick={() => setSelectedTransaction(null)}>Tutup</button></div>
          <div className="history-receipt">
            <h2>Struk Transaksi</h2>
            <div className="history-receipt-info">
              <p>No. Transaksi: {selectedTransaction.code}</p>
              <p>Tanggal: {selectedTransaction.date}</p>
              <p>Kasir: {selectedTransaction.cashier}</p>
            </div>
            <table className="history-detail-table">
              <thead><tr><th>Produk</th><th>Jumlah</th><th>Harga</th><th>Subtotal</th></tr></thead>
              <tbody>{selectedTransaction.items.map((item, index) => (
                <tr key={`${item.productId}-${index}`}>
                  <td>{item.name}</td><td>{item.quantity}</td>
                  <td>{money(item.price)}</td><td>{money(item.subtotal)}</td>
                </tr>
              ))}</tbody>
            </table>
            <div className="history-summary">
              <p><span>Total</span><strong>{money(selectedTransaction.total)}</strong></p>
              <p><span>Pembayaran</span><span>{money(selectedTransaction.payment)}</span></p>
              <p><span>Kembalian</span><span>{money(selectedTransaction.change)}</span></p>
            </div>
          </div>
          <button type="button" className="history-print-btn" onClick={() => window.print()}>Cetak Ulang Struk</button>
        </section>
      )}
    </main>
  )
}
