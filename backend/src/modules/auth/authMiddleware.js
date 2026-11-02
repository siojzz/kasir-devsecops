const { createHash, timingSafeEqual } = require('node:crypto')
const pool = require('../../config/db')

const SESSION_COOKIE = 'kasir.sid'
const IDLE_MS = 30 * 60 * 1000
const ABSOLUTE_MS = 8 * 60 * 60 * 1000

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/'
  }
}

function sameToken(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const first = Buffer.from(a)
  const second = Buffer.from(b)
  return first.length === second.length && timingSafeEqual(first, second)
}

async function loadSession(req, res, next) {
  try {
    const rawId = req.cookies?.[SESSION_COOKIE]
    if (!rawId) return next()

    if (!/^[a-f0-9]{64}$/.test(rawId)) {
      res.clearCookie(SESSION_COOKIE, cookieOptions())
      return next()
    }

    const key = createHash('sha256').update(rawId).digest('hex')
    const { rows } = await pool.query(
      `SELECT s.session_data, u.id, u.name, u.email, u.role, u.is_active
         FROM session_store s
         JOIN users u ON u.id = s.user_id
        WHERE s.session_key = $1 AND s.expires_at > NOW()`,
      [key]
    )

    const record = rows[0]
    if (!record) {
      res.clearCookie(SESSION_COOKIE, cookieOptions())
      return next()
    }

    const createdAt = Date.parse(record.session_data?.createdAt)
    const csrfToken = record.session_data?.csrfToken
    const absoluteExpiry = createdAt + ABSOLUTE_MS
    const expiresAt = Math.min(Date.now() + IDLE_MS, absoluteExpiry)

    if (!record.is_active || !Number.isFinite(createdAt) ||
        typeof csrfToken !== 'string' || expiresAt <= Date.now()) {
      await pool.query('DELETE FROM session_store WHERE session_key = $1', [key])
      res.clearCookie(SESSION_COOKIE, cookieOptions())
      return next()
    }

    const updated = await pool.query(
      `UPDATE session_store SET expires_at = $2
        WHERE session_key = $1 AND expires_at > NOW()`,
      [key, new Date(expiresAt)]
    )

    if (updated.rowCount === 0) {
      res.clearCookie(SESSION_COOKIE, cookieOptions())
      return next()
    }

    res.cookie(SESSION_COOKIE, rawId, {
      ...cookieOptions(),
      maxAge: expiresAt - Date.now()
    })

    req.auth = {
      key,
      csrfToken,
      user: {
        id: record.id,
        name: record.name,
        email: record.email,
        role: record.role
      }
    }
    next()
  } catch (error) {
    next(error)
  }
}

function requireAuth(req, res, next) {
  if (!req.auth) return res.status(401).json({ message: 'Silakan login' })
  next()
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.auth) return res.status(401).json({ message: 'Silakan login' })
    if (req.auth.user.role !== role) {
      return res.status(403).json({ message: 'Akses ditolak' })
    }
    next()
  }
}

function requireSessionCsrf(req, res, next) {
  if (!req.auth || !sameToken(req.get('x-csrf-token'), req.auth.csrfToken)) {
    return res.status(403).json({ message: 'Token CSRF tidak valid' })
  }
  next()
}

module.exports = {
  SESSION_COOKIE,
  IDLE_MS,
  cookieOptions,
  sameToken,
  loadSession,
  requireAuth,
  requireRole,
  requireSessionCsrf
}
