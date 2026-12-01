const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const bcrypt = require('bcrypt')
const pool = require('./src/config/db')

const origin = 'https://frontend:8443'

async function checkAuth() {
  const password = randomBytes(24).toString('hex')
  const runId = randomBytes(8).toString('hex')
  const email = `staging-cashier-${runId}@example.invalid`
  await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
    ['Staging Cashier', email, await bcrypt.hash(password, 12), 'KASIR']
  )

  const anonymous = await fetch(origin + '/api/auth/me')
  assert.equal(anonymous.status, 401)
  assert.equal(anonymous.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(anonymous.headers.get('strict-transport-security'), 'max-age=31536000')

  const prelogin = await fetch(origin + '/api/auth/csrf')
  assert.equal(prelogin.status, 200)
  const { csrfToken: preloginToken } = await prelogin.json()
  const preloginCookie = prelogin.headers.getSetCookie()
    .find((cookie) => cookie.startsWith('kasir.csrf-init='))
  assert.ok(preloginCookie)

  const login = await fetch(origin + '/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-CSRF-Token': preloginToken,
      Cookie: preloginCookie.split(';', 1)[0]
    },
    body: JSON.stringify({ email, password })
  })
  assert.equal(login.status, 200)
  const { csrfToken, user } = await login.json()
  assert.equal(user.role, 'KASIR')
  const session = login.headers.getSetCookie()
    .find((cookie) => !cookie.startsWith('kasir.csrf-init='))
  assert.ok(session)
  assert.ok(/;\s*Secure(?:;|$)/i.test(session), 'Session cookie missing Secure')
  assert.ok(/;\s*HttpOnly(?:;|$)/i.test(session), 'Session cookie missing HttpOnly')
  assert.ok(/;\s*SameSite=Lax(?:;|$)/i.test(session), 'Session cookie missing SameSite=Lax')
  const headers = { Cookie: session.split(';', 1)[0] }

  assert.equal((await fetch(origin + '/api/auth/me', { headers })).status, 200)
  assert.equal((await fetch(origin + '/api/admin/cashiers', { headers })).status, 403)

  const { rows: [category] } = await pool.query(
    'INSERT INTO categories (name) VALUES ($1) RETURNING id', [`Demo ${runId}`]
  )
  const { rows: [product] } = await pool.query(
    'INSERT INTO products (category_id, name, price, stock) VALUES ($1, $2, $3, $4) RETURNING id',
    [category.id, 'Produk Demo', 15000, 5]
  )
  const checkout = () => fetch(origin + '/api/transactions', {
    method: 'POST',
    headers: {
      ...headers, 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken,
      'Idempotency-Key': randomCheckoutKey
    },
    body: JSON.stringify({ items: [{ productId: Number(product.id), quantity: 2 }], payment: 50000 })
  })
  const randomCheckoutKey = randomBytes(16).toString('hex')
  const sale = await checkout()
  assert.equal(sale.status, 201)
  const { data: receipt } = await sale.json()
  assert.equal(receipt.total, 30000)
  assert.equal(receipt.change, 20000)
  const retry = await checkout()
  assert.equal(retry.status, 200)
  const replay = await retry.json()
  assert.equal(replay.replayed, true)
  assert.equal(replay.data.id, receipt.id)
  const { rows: [updated] } = await pool.query('SELECT stock FROM products WHERE id = $1', [product.id])
  assert.equal(updated.stock, 3)
  const history = await fetch(origin + '/api/transactions', { headers })
  assert.equal(history.status, 200)
  const { transactions } = await history.json()
  assert.deepEqual(transactions.map(({ id }) => id), [receipt.id])
  console.log('PASS checkout, receipt, stock, idempotency, cashier history')

  assert.equal((await fetch(origin + '/api/auth/logout', { method: 'POST', headers })).status, 403)
  assert.equal((await fetch(origin + '/api/auth/logout', {
    method: 'POST',
    headers: { ...headers, 'X-CSRF-Token': csrfToken }
  })).status, 204)
  assert.equal((await fetch(origin + '/api/auth/me', { headers })).status, 401)
  console.log('PASS HTTPS, login, session cookie, RBAC, CSRF, logout')
}

checkAuth().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
}).finally(() => pool.end())
