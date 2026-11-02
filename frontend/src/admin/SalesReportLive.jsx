import { useEffect, useState } from 'react'
import { apiRequest } from '../api/request.js'
import './SalesReport.css'

const money = (amount) => new Intl.NumberFormat('id-ID', {
  style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
}).format(Number(amount))

export default function SalesReportLive() {
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [report, setReport] = useState({ summary: { totalSales: '0', totalTransactions: '0', totalUnits: '0' }, transactions: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const invalidRange = Boolean(startDate && endDate && startDate > endDate)

  useEffect(() => {
    if (invalidRange) return
    const controller = new AbortController()
    const params = new URLSearchParams()
    if (startDate) params.set('startDate', startDate)
    if (endDate) params.set('endDate', endDate)
    const suffix = params.size ? `?${params.toString()}` : ''
    setLoading(true)
    setError('')
    apiRequest(`/api/admin/reports/sales${suffix}`, { signal: controller.signal })
      .then(setReport)
      .catch((err) => { if (!controller.signal.aborted) setError(err.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [startDate, endDate, invalidRange])

  const { summary, transactions } = report
  return (
    <section className="sales-report">
      <header className="sales-report-header"><h1>Laporan Penjualan</h1><p>Ringkasan penjualan dari database.</p></header>
      <div className="sales-report-content">
        <div className="sales-report-filter">
          <div className="sales-report-field"><label htmlFor="report-start-date">Tanggal Mulai</label>
            <input id="report-start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
          <div className="sales-report-field"><label htmlFor="report-end-date">Tanggal Akhir</label>
            <input id="report-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div>
          <button type="button" className="sales-report-reset" onClick={() => { setStartDate(''); setEndDate('') }}>Reset</button>
        </div>
        {invalidRange && <p className="sales-report-error" role="alert">Tanggal akhir tidak boleh lebih awal dari tanggal mulai.</p>}
        {error && <p className="sales-report-error" role="alert">{error}</p>}
        <div className="sales-report-summary">
          <div><span>Total Penjualan</span><strong>{money(invalidRange ? 0 : summary.totalSales)}</strong></div>
          <div><span>Jumlah Transaksi</span><strong>{invalidRange ? 0 : summary.totalTransactions}</strong></div>
          <div><span>Unit Terjual</span><strong>{invalidRange ? 0 : summary.totalUnits}</strong></div>
        </div>
        <div className="sales-report-table-heading"><h2>Rincian Penjualan</h2>
          <p>{loading ? 'Memuat...' : `${invalidRange ? 0 : transactions.length} transaksi ditampilkan (maksimal 1000 baris)`}</p></div>
        <div className="sales-report-table-wrap">
          <table className="sales-report-table">
            <thead><tr><th>No. Transaksi</th><th>Tanggal</th><th>Kasir</th><th>Unit</th><th>Total</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="5">Memuat laporan...</td></tr> : (invalidRange || transactions.length === 0) ? (
                <tr><td colSpan="5" className="sales-report-empty">{invalidRange ? 'Perbaiki rentang tanggal.' : 'Tidak ada transaksi pada periode ini.'}</td></tr>
              ) : transactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td>{transaction.code}</td><td>{transaction.date}</td><td>{transaction.cashier}</td>
                  <td>{transaction.units}</td><td>{money(transaction.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
