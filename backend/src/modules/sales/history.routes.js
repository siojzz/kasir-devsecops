const express = require('express')
const pool = require('../../config/db')
const { requireAuth } = require('../auth/authMiddleware')
const { recordAudit } = require('../audit/audit')
const { isDate, validTransactionId, validSearch } = require('./salesValidation')

const router = express.Router()
router.use(requireAuth)
router.use((req, res, next) => {
  if (!['ADMIN', 'KASIR'].includes(req.auth.user.role)) {
    return res.status(403).json({ message: 'Akses ditolak' })
  }
  next()
})

// GET /api/transactions?search=TRX&date=YYYY-MM-DD
// Admin melihat semua; Kasir hanya transaksi yang cashier_id-nya cocok dengan session.
router.get('/', async (req, res) => {
  const search = req.query.search ?? ''
  const date = req.query.date
  if (!validSearch(search) || (date !== undefined && !isDate(date))) {
    return res.status(400).json({ message: 'Filter transaksi tidak valid' })
  }
  const isAdmin = req.auth.user.role === 'ADMIN'
  const searchValue = search.trim().replace(/[\\%_]/g, '\\$&')
  const { rows } = await pool.query(
    `SELECT t.id, t.transaction_code AS code, t.cashier_id AS "cashierId",
            to_char(t.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS date,
            u.name AS cashier, t.total_price::text AS total
       FROM transactions t
       JOIN users u ON u.id = t.cashier_id
      WHERE ($1::boolean OR t.cashier_id = $2)
        AND ($3::text = '' OR t.transaction_code ILIKE '%' || $3 || '%' ESCAPE '\\')
        AND ($4::text IS NULL OR (t.created_at AT TIME ZONE 'Asia/Jakarta')::date = $4::date)
      ORDER BY t.created_at DESC, t.id DESC
      LIMIT 200`,
    [isAdmin, req.auth.user.id, searchValue, date ?? null]
  )
  res.json({ transactions: rows })
})

// GET /api/transactions/:id — struk lama dibangun dari snapshot, bukan harga produk terkini.
router.get('/:id', async (req, res) => {
  if (!validTransactionId(req.params.id)) {
    return res.status(400).json({ message: 'ID transaksi tidak valid' })
  }
  const isAdmin = req.auth.user.role === 'ADMIN'
  const { rows } = await pool.query(
    `SELECT t.id, t.transaction_code AS code, t.cashier_id AS "cashierId",
            to_char(t.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS date,
            u.name AS cashier, t.total_price::text AS total,
            t.payment::text AS payment, t.change::text AS change
       FROM transactions t
       JOIN users u ON u.id = t.cashier_id
      WHERE t.id = $1 AND ($2::boolean OR t.cashier_id = $3)`,
    [req.params.id, isAdmin, req.auth.user.id]
  )
  if (!rows.length) {
    // 404 juga digunakan saat kasir mencoba melihat transaksi pengguna lain,
    // sehingga tidak mengungkap keberadaan transaksi milik orang lain.
    await recordAudit(req.auth.user.id, 'TRANSACTION_ACCESS', 'transactions', req.params.id, 'DENIED')
    return res.status(404).json({ message: 'Transaksi tidak ditemukan' })
  }
  const { rows: items } = await pool.query(
    `SELECT product_id AS "productId", product_name_snapshot AS name,
            quantity, price::text AS price, subtotal::text AS subtotal
       FROM transaction_details WHERE transaction_id = $1 ORDER BY id`,
    [req.params.id]
  )
  res.json({ transaction: { ...rows[0], items } })
})

module.exports = router
