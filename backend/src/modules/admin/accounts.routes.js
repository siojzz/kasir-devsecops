const express = require('express')
const bcrypt = require('bcrypt')
const pool = require('../../config/db')
const { requireRole, requireSessionCsrf } = require('../auth/authMiddleware')
const { recordAudit } = require('../audit/audit')
const { validateAccount, validId } = require('./accountValidation')

const router = express.Router()
router.use(async (req, res, next) => {
  if (req.auth?.user.role !== 'ADMIN') {
    try {
      await recordAudit(req.auth?.user.id, 'ACCESS_DENIED', 'admin_api', req.path, 'DENIED')
    } catch (error) { return next(error) }
  }
  next()
})
router.use(requireRole('ADMIN'))

router.get('/cashiers', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT id, name, email, is_active AS "isActive"
       FROM users WHERE role = 'KASIR' ORDER BY id ASC LIMIT 500`
  )
  res.json({ accounts: rows })
})

router.post('/cashiers', requireSessionCsrf, async (req, res) => {
  const error = validateAccount(req.body, true)
  if (error) return res.status(400).json({ message: error })

  const { name, email, password } = req.body
  const hash = await bcrypt.hash(password, 12)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'KASIR')
       RETURNING id, name, email, is_active AS "isActive"`,
      [name.trim(), email.trim().toLowerCase(), hash]
    )
    await recordAudit(req.auth.user.id, 'ACCOUNT_CREATE', 'users', rows[0].id, 'SUCCESS', client)
    await client.query('COMMIT')
    res.status(201).json({ account: rows[0] })
  } catch (err) {
    await client.query('ROLLBACK')
    if (err.code === '23505') return res.status(409).json({ message: 'Email sudah digunakan' })
    throw err
  } finally {
    client.release()
  }
})

router.patch('/cashiers/:id', requireSessionCsrf, async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'ID akun tidak valid' })
  const error = validateAccount(req.body)
  if (error) return res.status(400).json({ message: error })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `UPDATE users SET name = $1, email = $2, updated_at = NOW()
       WHERE id = $3 AND role = 'KASIR'
       RETURNING id, name, email, is_active AS "isActive"`,
      [req.body.name.trim(), req.body.email.trim().toLowerCase(), req.params.id]
    )
    if (!rows[0]) {
      await client.query('ROLLBACK')
      return res.status(404).json({ message: 'Akun kasir tidak ditemukan' })
    }
    await recordAudit(req.auth.user.id, 'ACCOUNT_UPDATE', 'users', rows[0].id, 'SUCCESS', client)
    await client.query('COMMIT')
    res.json({ account: rows[0] })
  } catch (err) {
    await client.query('ROLLBACK')
    if (err.code === '23505') return res.status(409).json({ message: 'Email sudah digunakan' })
    throw err
  } finally {
    client.release()
  }
})

router.patch('/cashiers/:id/status', requireSessionCsrf, async (req, res) => {
  if (!validId(req.params.id) || typeof req.body?.isActive !== 'boolean') {
    return res.status(400).json({ message: 'ID atau status akun tidak valid' })
  }
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `UPDATE users SET is_active = $1, updated_at = NOW()
       WHERE id = $2 AND role = 'KASIR'
       RETURNING id, name, email, is_active AS "isActive"`,
      [req.body.isActive, req.params.id]
    )
    if (!rows[0]) {
      await client.query('ROLLBACK')
      return res.status(404).json({ message: 'Akun kasir tidak ditemukan' })
    }
    if (!req.body.isActive) {
      await client.query('DELETE FROM session_store WHERE user_id = $1', [req.params.id])
    }
    await recordAudit(req.auth.user.id, 'ACCOUNT_STATUS', 'users', rows[0].id, 'SUCCESS', client)
    await client.query('COMMIT')
    res.json({ account: rows[0] })
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
})

module.exports = router
