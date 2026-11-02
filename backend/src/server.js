require('dotenv').config()

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL belum diisi di backend/.env')
}
if (!process.env.CSRF_SECRET || process.env.CSRF_SECRET.length < 32) {
  throw new Error('CSRF_SECRET harus diisi nilai acak minimal 32 karakter')
}

const express = require('express')
const cookieParser = require('cookie-parser')
const pool = require('./config/db')
const authRoutes = require('./modules/auth/auth.routes')
const { loadSession } = require('./modules/auth/authMiddleware')
const accountRoutes = require('./modules/admin/accounts.routes')
const reportRoutes = require('./modules/sales/reports.routes')
const transactionRoutes = require('./modules/sales/transactions.routes')

const app = express()
app.disable('x-powered-by')
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)

app.use(express.json({ limit: '16kb' }))
app.use(cookieParser())
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('X-Frame-Options', 'DENY')
  next()
})
app.use('/api/auth', authRoutes)
app.use('/api/admin/reports', loadSession, reportRoutes)
app.use('/api/admin', loadSession, accountRoutes)
app.use('/api/transactions', loadSession, transactionRoutes)

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1')
  res.json({ status: 'ok' })
})

app.use((err, _req, res, _next) => {
  console.error('API error:', err.code || err.name)
  if (err.code === '42P01' && /transactions|transaction_details/.test(err.message)) {
    return res.status(503).json({ message: 'Modul penjualan belum terhubung ke database' })
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'JSON tidak valid' })
  }
  res.status(500).json({ message: 'Terjadi kesalahan server' })
})

const port = Number(process.env.PORT || 3000)
app.listen(port, () => {
  console.log(`Backend kasir berjalan di port ${port}`)
})
