// Pemeriksaan middleware dan parameter query TANPA database nyata.
// Ini bukan pengganti tes end-to-end PostgreSQL dan browser.
const test = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const pool = require('../src/config/db')
const historyRoutes = require('../src/modules/sales/history.routes')
const reportsRoutes = require('../src/modules/sales/reports.routes')

test('API riwayat & laporan memeriksa role dan kepemilikan data', async (t) => {
  const queries = []
  const originalQuery = pool.query
  pool.query = async (sql, params = []) => {
    queries.push({ sql, params })
    if (sql.includes('AS "totalSales"')) return { rows: [{ totalSales: '12000', totalTransactions: '1' }] }
    if (sql.includes('AS "totalUnits"')) return { rows: [{ totalUnits: '2' }] }
    return { rows: [] }
  }
  const app = express()
  // Session buatan KHUSUS untuk menguji handler; tidak boleh masuk server production.
  app.use((req, _res, next) => {
    const role = req.get('x-test-role')
    if (role) req.auth = { user: { id: 2, role } }
    next()
  })
  app.use('/api/transactions', historyRoutes)
  app.use('/api/admin/reports', reportsRoutes)
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  const request = (path, role) => fetch(base + path, {
    headers: role ? { 'x-test-role': role } : {}
  })

  try {
    await t.test('tanpa login: riwayat harus 401', async () => {
      const response = await request('/api/transactions')
      assert.equal(response.status, 401)
    })
    await t.test('kasir: daftar dipaksa memakai cashier_id dari session', async () => {
      queries.length = 0
      const response = await request('/api/transactions', 'KASIR')
      assert.equal(response.status, 200)
      assert.equal(queries[0].params[0], false)
      assert.equal(queries[0].params[1], 2)
      assert.match(queries[0].sql, /t\.cashier_id\s*=\s*\$2/)
    })
    await t.test('admin: semua transaksi diizinkan', async () => {
      queries.length = 0
      const response = await request('/api/transactions', 'ADMIN')
      assert.equal(response.status, 200)
      assert.equal(queries[0].params[0], true)
    })
    await t.test('kasir: transaksi yang tidak ditemukan atau bukan miliknya menghasilkan 404', async () => {
      queries.length = 0
      const response = await request('/api/transactions/123', 'KASIR')
      assert.equal(response.status, 404)
      assert.match(queries[0].sql, /t\.cashier_id\s*=\s*\$3/)
      assert.equal(queries[0].params[2], 2)
      assert.ok(queries.some((q) => q.sql.includes('audit.audit_events')))
    })
    await t.test('ID SQL injection ditolak sebelum database', async () => {
      queries.length = 0
      const response = await request('/api/transactions/1%20OR%201=1', 'KASIR')
      assert.equal(response.status, 400)
      assert.equal(queries.length, 0)
    })
    await t.test('Kasir membuka laporan ditolak 403', async () => {
      const response = await request('/api/admin/reports/sales', 'KASIR')
      assert.equal(response.status, 403)
    })
    await t.test('tanggal laporan salah ditolak 400 sebelum query data', async () => {
      queries.length = 0
      const response = await request('/api/admin/reports/sales?startDate=2026-02-30', 'ADMIN')
      assert.equal(response.status, 400)
      assert.equal(queries.length, 0)
    })
    await t.test('laporan admin berhasil memproses ringkasan', async () => {
      const response = await request('/api/admin/reports/sales', 'ADMIN')
      assert.equal(response.status, 200)
      const data = await response.json()
      assert.equal(data.summary.totalSales, '12000')
      assert.equal(data.summary.totalUnits, '2')
    })
  } finally {
    pool.query = originalQuery
    await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()))
  }
})
