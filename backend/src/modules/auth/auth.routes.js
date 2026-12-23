const express = require('express')
const bcrypt = require('bcrypt')
const { randomBytes, createHmac, createHash } = require('node:crypto')
const { rateLimit } = require('express-rate-limit')
const pool = require('../../config/db')
const { csrfSecret } = require('../../config/secrets')
const { validateLogin } = require('./authValidation')
const {
  SESSION_COOKIE, IDLE_MS, cookieOptions, sameToken,
  loadSession, requireAuth, requireSessionCsrf
} = require('./authMiddleware')

const router = express.Router()
const PRELOGIN_COOKIE = 'kasir.csrf-init'
const PRELOGIN_MS = 10 * 60 * 1000
const dummyHash = bcrypt.hashSync('unused-demo-password', 12)

function preloginCookieOptions() {
  return { ...cookieOptions(), path: '/api/auth' }
}

function signPrelogin(nonce) {
  return createHmac('sha256', csrfSecret)
    .update(nonce)
    .digest('hex')
}

function requirePreloginCsrf(req, res, next) {
  const nonce = req.cookies?.[PRELOGIN_COOKIE]
  const supplied = req.get('x-csrf-token')
  if (!nonce || !/^[a-f0-9]{64}$/.test(nonce) ||
      !sameToken(supplied, signPrelogin(nonce))) {
    return res.status(403).json({ message: 'Token CSRF tidak valid' })
  }
  next()
}

router.use(loadSession)

router.get('/csrf', (req, res) => {
  if (req.auth) {
    return res.json({ csrfToken: req.auth.csrfToken })
  }

  const nonce = randomBytes(32).toString('hex')
  res.cookie(PRELOGIN_COOKIE, nonce, {
    ...preloginCookieOptions(),
    maxAge: PRELOGIN_MS
  })
  res.json({ csrfToken: signPrelogin(nonce) })
})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Terlalu banyak percobaan login. Coba lagi nanti.' }
})

router.post('/login', loginLimiter, requirePreloginCsrf, async (req, res) => {
  if (req.auth) return res.status(409).json({ message: 'Sudah login' })

  const errors = validateLogin(req.body)
  if (Object.keys(errors).length) {
    return res.status(400).json({ message: 'Input tidak valid', errors })
  }

  const email = req.body.email.trim().toLowerCase()
  const { rows } = await pool.query(
    `SELECT id, name, email, password_hash, role, is_active
       FROM users WHERE LOWER(email) = $1 LIMIT 1`,
    [email]
  )

  const account = rows[0]
  const matched = await bcrypt.compare(
    req.body.password,
    account ? account.password_hash : dummyHash
  )

  if (!account || !account.is_active || !matched) {
    return res.status(401).json({ message: 'Email atau password salah' })
  }

  const rawSessionId = randomBytes(32).toString('hex')
  const sessionKey = createHash('sha256').update(rawSessionId).digest('hex')
  const csrfToken = randomBytes(32).toString('hex')

  await pool.query(
    `INSERT INTO session_store
       (session_key, user_id, session_data, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [sessionKey, account.id, JSON.stringify({
      createdAt: new Date().toISOString(), csrfToken
    }), new Date(Date.now() + IDLE_MS)]
  )

  res.cookie(SESSION_COOKIE, rawSessionId, {
    ...cookieOptions(), maxAge: IDLE_MS
  })
  res.clearCookie(PRELOGIN_COOKIE, preloginCookieOptions())

  res.json({
    user: {
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role
    },
    csrfToken
  })
})

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.auth.user })
})

router.post('/logout', requireAuth, requireSessionCsrf, async (req, res) => {
  await pool.query('DELETE FROM session_store WHERE session_key = $1', [req.auth.key])
  res.clearCookie(SESSION_COOKIE, cookieOptions())
  res.status(204).end()
})

module.exports = router
