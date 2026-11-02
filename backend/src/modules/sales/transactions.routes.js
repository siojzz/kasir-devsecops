
const express = require('express')
const { createHash, randomBytes } = require('node:crypto')
const pool = require('../../config/db')
const {
  loadSession,
  requireAuth,
  requireRole,
  requireSessionCsrf
} = require('../auth/authMiddleware')

const router = express.Router()

function toCents(value) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value))

  if (!match) {
    throw new Error('Format harga database tidak valid')
  }

  return BigInt(match[1]) * 100n +
    BigInt((match[2] || '').padEnd(2, '0'))
}

function toDecimal(cents) {
  const whole = cents / 100n
  const fraction = String(cents % 100n).padStart(2, '0')

  return `${whole}.${fraction}`
}

function formatDate(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date)

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  )

  return `${values.year}-${values.month}-${values.day}`
}

async function getReceipt(client, transactionId, cashierName) {
  const { rows } = await client.query(
    `SELECT
       t.id,
       t.transaction_code,
       t.cashier_id,
       t.total_price::text AS total_price,
       t.payment::text AS payment,
       t.change::text AS change_amount,
       t.created_at,
       td.product_id,
       td.product_name_snapshot,
       td.quantity,
       td.price::text AS price,
       td.subtotal::text AS subtotal
     FROM transactions t
     JOIN transaction_details td
       ON td.transaction_id = t.id
     WHERE t.id = $1
     ORDER BY td.id`,
    [transactionId]
  )

  if (!rows.length) return null

  const transaction = rows[0]

  return {
    id: transaction.id,
    code: transaction.transaction_code,
    date: formatDate(transaction.created_at),
    cashierId: transaction.cashier_id,
    cashier: cashierName,
    items: rows.map((row) => ({
      productId: Number(row.product_id),
      name: row.product_name_snapshot,
      quantity: row.quantity,
      price: Number(row.price),
      subtotal: Number(row.subtotal)
    })),
    total: Number(transaction.total_price),
    payment: Number(transaction.payment),
    change: Number(transaction.change_amount)
  }
}

// POST /api/transactions
router.post(
  '/transactions',
  loadSession,
  requireAuth,
  requireRole('KASIR'),
  requireSessionCsrf,
  async (req, res) => {
    const { items, payment } = req.body || {}
    const idempotencyKey = req.get('Idempotency-Key')

    if (
      typeof idempotencyKey !== 'string' ||
      idempotencyKey.length < 8 ||
      idempotencyKey.length > 128
    ) {
      return res.status(400).json({
        message: 'Idempotency-Key wajib diisi dan harus valid'
      })
    }

    if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
      return res.status(400).json({
        message: 'Daftar produk tidak valid'
      })
    }

    if (
      typeof payment !== 'number' ||
      !Number.isSafeInteger(payment) ||
      payment < 0
    ) {
      return res.status(400).json({
        message: 'Nominal pembayaran tidak valid'
      })
    }

    const normalizedItems = []

    for (const item of items) {
      if (
        !Number.isSafeInteger(item?.productId) ||
        item.productId < 1 ||
        !Number.isSafeInteger(item?.quantity) ||
        item.quantity < 1 ||
        item.quantity > 2147483647
      ) {
        return res.status(400).json({
          message: 'Data produk atau jumlah pembelian tidak valid'
        })
      }

      normalizedItems.push({
        productId: item.productId,
        quantity: item.quantity
      })
    }

    const productIds = normalizedItems.map((item) => item.productId)

    if (new Set(productIds).size !== productIds.length) {
      return res.status(400).json({
        message: 'Produk yang sama tidak boleh dikirim berulang'
      })
    }

    normalizedItems.sort((a, b) => a.productId - b.productId)

    const requestHash = createHash('sha256')
      .update(JSON.stringify({
        items: normalizedItems,
        payment
      }))
      .digest('hex')

    const client = await pool.connect()
    let transactionStarted = false

    try {
      await client.query('BEGIN')
      transactionStarted = true

      // Cek apakah request dengan key yang sama sudah pernah diproses.
      const inserted = await client.query(
        `INSERT INTO sale_requests
           (cashier_id, idempotency_key, request_hash)
         VALUES ($1, $2, $3)
         ON CONFLICT (cashier_id, idempotency_key) DO NOTHING
         RETURNING id`,
        [req.auth.user.id, idempotencyKey, requestHash]
      )

      if (!inserted.rows.length) {
        const { rows } = await client.query(
          `SELECT request_hash, transaction_id
           FROM sale_requests
           WHERE cashier_id = $1 AND idempotency_key = $2
           FOR UPDATE`,
          [req.auth.user.id, idempotencyKey]
        )

        const previous = rows[0]

        if (!previous || previous.request_hash !== requestHash) {
          await client.query('ROLLBACK')
          transactionStarted = false

          return res.status(409).json({
            message: 'Idempotency key sudah digunakan untuk request berbeda'
          })
        }

        if (!previous.transaction_id) {
          await client.query('ROLLBACK')
          transactionStarted = false

          return res.status(409).json({
            message: 'Request transaksi belum selesai diproses'
          })
        }

        const receipt = await getReceipt(
          client,
          previous.transaction_id,
          req.auth.user.name
        )

        await client.query('COMMIT')
        transactionStarted = false

        return res.status(200).json({
          data: receipt,
          replayed: true
        })
      }

      // Kunci produk agar stok tidak berubah bersamaan saat checkout.
      const { rows: products } = await client.query(
        `SELECT id, name, price::text AS price, stock
         FROM products
         WHERE id = ANY($1::bigint[])
           AND is_active = TRUE
         ORDER BY id
         FOR UPDATE`,
        [productIds]
      )

      if (products.length !== normalizedItems.length) {
        await client.query('ROLLBACK')
        transactionStarted = false

        return res.status(404).json({
          message: 'Satu atau lebih produk tidak ditemukan'
        })
      }

      const productMap = new Map(
        products.map((product) => [String(product.id), product])
      )

      let totalCents = 0n
      const details = []

      for (const item of normalizedItems) {
        const product = productMap.get(String(item.productId))
        const priceCents = toCents(product.price)

        if (product.stock < item.quantity) {
          await client.query('ROLLBACK')
          transactionStarted = false

          return res.status(409).json({
            message: `Stok ${product.name} tidak mencukupi`,
            availableStock: product.stock,
            requestedQuantity: item.quantity
          })
        }

        const subtotalCents = priceCents * BigInt(item.quantity)
        totalCents += subtotalCents

        details.push({
          product,
          quantity: item.quantity,
          priceCents,
          subtotalCents,
          stockBefore: product.stock,
          stockAfter: product.stock - item.quantity
        })
      }

      const paymentCents = BigInt(payment) * 100n

      if (paymentCents < totalCents) {
        await client.query('ROLLBACK')
        transactionStarted = false

        return res.status(400).json({
          message: 'Pembayaran tunai tidak mencukupi',
          total: Number(toDecimal(totalCents))
        })
      }

      if (totalCents > 99999999999999n) {
        throw new Error('Total transaksi melebihi batas database')
      }

      const changeCents = paymentCents - totalCents

      const transactionCode =
        `TRX-${Date.now()}-${randomBytes(6).toString('hex').toUpperCase()}`

      // Simpan transaksi utama.
      const { rows: transactionRows } = await client.query(
        `INSERT INTO transactions
           (transaction_code, cashier_id, total_price, payment, change)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          transactionCode,
          req.auth.user.id,
          toDecimal(totalCents),
          toDecimal(paymentCents),
          toDecimal(changeCents)
        ]
      )

      const transactionId = transactionRows[0].id

      // Simpan detail, kurangi stok, dan catat pergerakan stok.
      for (const detail of details) {
        const { product, quantity, priceCents, subtotalCents } = detail

        await client.query(
          `INSERT INTO transaction_details
             (transaction_id, product_id, product_name_snapshot,
              quantity, price, subtotal)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            transactionId,
            product.id,
            product.name,
            quantity,
            toDecimal(priceCents),
            toDecimal(subtotalCents)
          ]
        )

        await client.query(
          `UPDATE products
           SET stock = $1, updated_at = NOW()
           WHERE id = $2`,
          [detail.stockAfter, product.id]
        )

        await client.query(
          `INSERT INTO stock_movements
             (product_id, actor_id, quantity_change,
              stock_before, stock_after, reason)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            product.id,
            req.auth.user.id,
            -quantity,
            detail.stockBefore,
            detail.stockAfter,
            `Penjualan ${transactionCode}`
          ]
        )
      }

      // Hubungkan request dengan transaksi yang berhasil dibuat.
      await client.query(
        `UPDATE sale_requests
         SET transaction_id = $1
         WHERE cashier_id = $2 AND idempotency_key = $3`,
        [transactionId, req.auth.user.id, idempotencyKey]
      )

      const receipt = await getReceipt(
        client,
        transactionId,
        req.auth.user.name
      )

      await client.query('COMMIT')
      transactionStarted = false

      res.status(201).json({
        data: receipt,
        replayed: false
      })
    } catch (err) {
      if (transactionStarted) {
        await client.query('ROLLBACK')
      }

      throw err
    } finally {
      client.release()
    }
  }
)

module.exports = router
