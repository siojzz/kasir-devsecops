const test = require('node:test')
const assert = require('node:assert/strict')
const { isDate, validateDateRange, validTransactionId, validSearch } = require('../src/modules/sales/salesValidation')

test('tanggal valid diterima, tanggal mustahil ditolak', () => {
  assert.equal(isDate('2024-02-29'), true)
  assert.equal(isDate('2026-02-30'), false)
  assert.equal(isDate('2025-02-29'), false)
  assert.equal(isDate(['2026-11-03']), false)
})

test('rentang laporan divalidasi sebelum query database', () => {
  assert.equal(validateDateRange(undefined, undefined), null)
  assert.equal(validateDateRange('2026-11-01', '2026-11-02'), null)
  assert.ok(validateDateRange('2026-11-03', '2026-11-01'))
  assert.ok(validateDateRange('2024-01-01', '2026-11-03'))
})

test('ID transaksi dibatasi ke BIGINT positif', () => {
  assert.equal(validTransactionId('1'), true)
  assert.equal(validTransactionId('9223372036854775807'), true)
  assert.equal(validTransactionId('9223372036854775808'), false)
  assert.equal(validTransactionId('0 OR 1=1'), false)
  assert.equal(validTransactionId('-2'), false)
})

test('filter pencarian hanya menerima string singkat tanpa kontrol', () => {
  assert.equal(validSearch('TRX-001'), true)
  assert.equal(validSearch('x'.repeat(81)), false)
  assert.equal(validSearch('TRX\n123'), false)
  assert.equal(validSearch(['TRX']), false)
})
