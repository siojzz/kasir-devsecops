const express = require('express')
const pool = require('../../config/db')
const { requireAuth } = require('../auth/authMiddleware')
const { validId } = require('../admin/accountValidation')
const { isDate } = require('./salesValidation')
const { recordAudit } = require('../audit/audit')

const router = express.Router()
router.use(requireAuth)

// Kontrak tabel mengikuti desain sistem (TRANSACTIONS dan TRANSACTION_DETAILS).
// Menunggu migrasi penjualan dari modul yang dikerjakan reyjaya17.
router.get('/', async (req, res) => {
  const search = req.query.search ?? ''
  const date = req.query.date
  if (typeof search !== 'string' || search.length > 80 ||
      (date !== undefined && !isDate(date))) {
    return res.status(400).json({ message: 'Filter transaksi tidak valid' })
  }

  const isAdmin = req.auth.user.role === 'ADMIN'
  const { rows } = await pool.query(
    `SELECT t.id, t.transaction_code AS code,
            to_char(t.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS date,
            u.name AS cashier, t.total_price::text AS total
       FROM transactions t JOIN users u ON u.id = t.cashier_id
      WHERE ($1::boolean OR t.cashier_id = $2)
        AND ($3::text = '' OR t.transaction_code ILIKE '%' || $3 || '%')
        AND ($4::text IS NULL OR (t.created_at AT TIME ZONE 'Asia/Jakarta')::date = $4::date)
      ORDER BY t.created_at DESC, t.id DESC LIMIT 200`,
    [isAdmin, req.auth.user.id, search.trim(), date ?? null]
  )
  res.json({ transactions: rows })
})

router.get('/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID transaksi tidak valid' })
  const isAdmin = req.auth.user.role === 'ADMIN'
  const { rows } = await pool.query(
    `SELECT t.id, t.transaction_code AS code,
            to_char(t.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS date,
            u.name AS cashier, t.total_price::text AS total,
            t.payment::text AS payment, t.change::text AS change
       FROM transactions t JOIN users u ON u.id = t.cashier_id
      WHERE t.id = $1 AND ($2::boolean OR t.cashier_id = $3)`,
    [req.params.id, isAdmin, req.auth.user.id]
  )
  if (!rows[0]) {
    await recordAudit(req.auth.user.id, 'TRANSACTION_ACCESS', 'transactions', req.params.id, 'DENIED')
    return res.status(404).json({ message: 'Transaksi tidak ditemukan' })
  }
  const details = await pool.query(
    `SELECT product_name_snapshot AS name, quantity,
            price::text AS price, subtotal::text AS subtotal
       FROM transaction_details WHERE transaction_id = $1 ORDER BY id`,
    [req.params.id]
  )
  res.json({ transaction: { ...rows[0], items: details.rows } })
})

module.exports = router
