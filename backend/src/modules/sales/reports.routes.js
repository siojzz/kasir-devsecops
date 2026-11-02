const express = require('express')
const pool = require('../../config/db')
const { requireRole } = require('../auth/authMiddleware')
const { recordAudit } = require('../audit/audit')
const { validateDateRange } = require('./salesValidation')

const router = express.Router()
router.use(async (req, res, next) => {
  if (req.auth && req.auth.user.role !== 'ADMIN') {
    await recordAudit(req.auth.user.id, 'ACCESS_DENIED', 'reports_api', req.path, 'DENIED')
  }
  next()
})
router.use(requireRole('ADMIN'))

router.get('/sales', async (req, res) => {
  const { startDate, endDate } = req.query
  const error = validateDateRange(startDate, endDate)
  if (error) return res.status(400).json({ message: error })
  const params = [startDate ?? null, endDate ?? null]
  const filter = `($1::text IS NULL OR (t.created_at AT TIME ZONE 'Asia/Jakarta')::date >= $1::date)
       AND ($2::text IS NULL OR (t.created_at AT TIME ZONE 'Asia/Jakarta')::date <= $2::date)`

  // Baris laporan dibatasi, tetapi angka ringkasan dihitung dari seluruh data pada rentang.
  const { rows } = await pool.query(
    `SELECT t.id, t.transaction_code AS code,
            to_char(t.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS date,
            u.name AS cashier, t.total_price::text AS total,
            COALESCE(SUM(d.quantity), 0)::bigint::text AS units
       FROM transactions t
       JOIN users u ON u.id = t.cashier_id
       LEFT JOIN transaction_details d ON d.transaction_id = t.id
      WHERE ${filter}
      GROUP BY t.id, u.name
      ORDER BY t.created_at DESC, t.id DESC LIMIT 1000`,
    params
  )
  const summary = await pool.query(
    `SELECT COALESCE(SUM(t.total_price), 0)::text AS "totalSales",
            COUNT(*)::bigint::text AS "totalTransactions"
       FROM transactions t WHERE ${filter}`,
    params
  )
  const units = await pool.query(
    `SELECT COALESCE(SUM(d.quantity), 0)::bigint::text AS "totalUnits"
       FROM transactions t
       JOIN transaction_details d ON d.transaction_id = t.id
      WHERE ${filter}`,
    params
  )

  res.json({ summary: { ...summary.rows[0], ...units.rows[0] }, transactions: rows })
})

module.exports = router
