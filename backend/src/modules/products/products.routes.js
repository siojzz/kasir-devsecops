const express = require('express')
const pool = require('../../config/db')
const {
  loadSession,
  requireAuth,
  requireRole,
  requireSessionCsrf
} = require('../auth/authMiddleware')

const router = express.Router()

router.use(loadSession, requireAuth)

// GET /api/categories
router.get('/categories', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT id, name
     FROM categories
     ORDER BY name ASC`
  )

  res.json({ data: rows })
})

// GET /api/products
router.get('/products', async (req, res) => {
  const { search, category_id } = req.query

  const conditions = ['p.is_active = TRUE']
  const values = []

  if (search) {
    values.push(`%${search.trim()}%`)
    conditions.push(`p.name ILIKE $${values.length}`)
  }

  if (category_id !== undefined) {
    if (!/^[1-9]\d*$/.test(category_id)) {
      return res.status(400).json({
        message: 'Kategori tidak valid'
      })
    }

    values.push(category_id)
    conditions.push(`p.category_id = $${values.length}`)
  }

  const { rows } = await pool.query(
    `SELECT
       p.id,
       p.name,
       p.category_id,
       c.name AS category_name,
       p.price,
       p.stock
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY p.name ASC`,
    values
  )

  res.json({ data: rows })
})
// POST /api/categories
router.post(
  '/categories',
  requireRole('ADMIN'),
  requireSessionCsrf,
  async (req, res) => {
    const name = typeof req.body?.name === 'string'
      ? req.body.name.trim()
      : ''

    if (!name || name.length > 80) {
      return res.status(400).json({
        message: 'Nama kategori wajib diisi (maksimal 80 karakter)'
      })
    }

    try {
      const { rows } = await pool.query(
        `INSERT INTO categories (name)
         VALUES ($1)
         RETURNING id, name`,
        [name]
      )

      res.status(201).json({ data: rows[0] })
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({
          message: 'Kategori sudah tersedia'
        })
      }

      throw err
    }
  }
)


// POST /api/products
router.post(
  '/products',
  requireRole('ADMIN'),
  requireSessionCsrf,
  async (req, res) => {
    const { category_id, price } = req.body || {}
    const name = typeof req.body?.name === 'string'
      ? req.body.name.trim()
      : ''

    const categoryId = Number(category_id)
    const productPrice = Number(price)

    if (!name || name.length > 120) {
      return res.status(400).json({
        message: 'Nama produk wajib diisi (maksimal 120 karakter)'
      })
    }

    if (!Number.isSafeInteger(categoryId) || categoryId < 1) {
      return res.status(400).json({
        message: 'Kategori produk tidak valid'
      })
    }

    if (
      price === null ||
      price === undefined ||
      price === '' ||
      !Number.isFinite(productPrice) ||
      productPrice < 0
    ) {
      return res.status(400).json({
        message: 'Harga produk tidak valid'
      })
    }

    try {
      const { rows } = await pool.query(
        `INSERT INTO products (category_id, name, price)
         VALUES ($1, $2, $3)
         RETURNING id, category_id, name, price, stock`,
        [categoryId, name, productPrice]
      )

      res.status(201).json({ data: rows[0] })
    } catch (err) {
      if (err.code === '23503') {
        return res.status(400).json({
          message: 'Kategori tidak ditemukan'
        })
      }

      throw err
    }
  }
)
// PATCH /api/products/:id
router.patch(
  '/products/:id',
  requireRole('ADMIN'),
  requireSessionCsrf,
  async (req, res) => {
    const productId = req.params.id
    const body = req.body || {}
    const updates = []
    const values = []

    if (!/^[1-9]\d*$/.test(productId)) {
      return res.status(400).json({
        message: 'ID produk tidak valid'
      })
    }

    if (Object.hasOwn(body, 'name')) {
      const name = typeof body.name === 'string'
        ? body.name.trim()
        : ''

      if (!name || name.length > 120) {
        return res.status(400).json({
          message: 'Nama produk tidak valid'
        })
      }

      values.push(name)
      updates.push(`name = $${values.length}`)
    }

    if (Object.hasOwn(body, 'category_id')) {
      const categoryId = body.category_id

      if (!Number.isSafeInteger(categoryId) || categoryId < 1) {
        return res.status(400).json({
          message: 'Kategori produk tidak valid'
        })
      }

      values.push(categoryId)
      updates.push(`category_id = $${values.length}`)
    }

    if (Object.hasOwn(body, 'price')) {
      const price = body.price

      if (
        typeof price !== 'number' ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        return res.status(400).json({
          message: 'Harga produk tidak valid'
        })
      }

      values.push(price)
      updates.push(`price = $${values.length}`)
    }

    if (!updates.length) {
      return res.status(400).json({
        message: 'Tidak ada data produk yang diubah'
      })
    }

    values.push(productId)

    try {
      const { rows } = await pool.query(
        `UPDATE products
         SET ${updates.join(', ')}, updated_at = NOW()
         WHERE id = $${values.length} AND is_active = TRUE
         RETURNING id, category_id, name, price, stock`,
        values
      )

      if (!rows.length) {
        return res.status(404).json({
          message: 'Produk tidak ditemukan'
        })
      }

      res.json({ data: rows[0] })
    } catch (err) {
      if (err.code === '23503') {
        return res.status(400).json({
          message: 'Kategori tidak ditemukan'
        })
      }

      throw err
    }
  }
)
// PATCH /api/products/:id/stock
router.patch(
  '/products/:id/stock',
  requireRole('ADMIN'),
  requireSessionCsrf,
  async (req, res) => {
    const { quantity_change, reason } = req.body || {}
    const productId = req.params.id
    const cleanReason = typeof reason === 'string'
      ? reason.trim()
      : ''

    if (!/^[1-9]\d*$/.test(productId)) {
      return res.status(400).json({
        message: 'ID produk tidak valid'
      })
    }

    if (
      !Number.isSafeInteger(quantity_change) ||
      quantity_change === 0 ||
      Math.abs(quantity_change) > 2147483647
    ) {
      return res.status(400).json({
        message: 'Perubahan stok tidak valid'
      })
    }

    if (!cleanReason || cleanReason.length > 255) {
      return res.status(400).json({
        message: 'Alasan perubahan stok wajib diisi (maksimal 255 karakter)'
      })
    }

    const client = await pool.connect()

    try {
      await client.query('BEGIN')

      const { rows } = await client.query(
        `SELECT id, name, stock
         FROM products
         WHERE id = $1 AND is_active = TRUE
         FOR UPDATE`,
        [productId]
      )

      if (!rows.length) {
        await client.query('ROLLBACK')
        return res.status(404).json({
          message: 'Produk tidak ditemukan'
        })
      }

      const product = rows[0]
      const stockAfter = product.stock + quantity_change

      if (stockAfter < 0 || stockAfter > 2147483647) {
        await client.query('ROLLBACK')
        return res.status(400).json({
          message: 'Perubahan melebihi batas stok yang tersedia'
        })
      }

      await client.query(
        `UPDATE products
         SET stock = $1, updated_at = NOW()
         WHERE id = $2`,
        [stockAfter, productId]
      )

      const { rows: movements } = await client.query(
        `INSERT INTO stock_movements
         (product_id, actor_id, quantity_change, stock_before, stock_after, reason)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, quantity_change, stock_before, stock_after, reason, created_at`,
        [
          productId,
          req.auth.user.id,
          quantity_change,
          product.stock,
          stockAfter,
          cleanReason
        ]
      )

      await client.query('COMMIT')

      res.json({
        data: {
          product: {
            id: product.id,
            name: product.name,
            stock: stockAfter
          },
          movement: movements[0]
        }
      })
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }
)
// DELETE /api/categories/:id
router.delete(
  '/categories/:id',
  requireRole('ADMIN'),
  requireSessionCsrf,
  async (req, res) => {
    const categoryId = req.params.id

    if (!/^[1-9]\d*$/.test(categoryId)) {
      return res.status(400).json({
        message: 'ID kategori tidak valid'
      })
    }

    const client = await pool.connect()

    try {
      await client.query('BEGIN')

      const { rows } = await client.query(
        `SELECT id, name
         FROM categories
         WHERE id = $1
         FOR UPDATE`,
        [categoryId]
      )

      if (!rows.length) {
        await client.query('ROLLBACK')
        return res.status(404).json({
          message: 'Kategori tidak ditemukan'
        })
      }

      const used = await client.query(
        `SELECT EXISTS (
           SELECT 1 FROM products
           WHERE category_id = $1
         ) AS is_used`,
        [categoryId]
      )

      if (used.rows[0].is_used) {
        await client.query('ROLLBACK')
        return res.status(409).json({
          message: 'Kategori masih digunakan oleh produk'
        })
      }

      await client.query(
        'DELETE FROM categories WHERE id = $1',
        [categoryId]
      )

      await client.query('COMMIT')

      res.status(204).end()
    } catch (err) {
      await client.query('ROLLBACK')
      throw err
    } finally {
      client.release()
    }
  }
)
module.exports = router