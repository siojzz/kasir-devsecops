const test = require('node:test')
const assert = require('node:assert/strict')
const { validateAccount, validId } = require('../src/modules/admin/accountValidation')
const { validateDateRange } = require('../src/modules/sales/salesValidation')

const account = { name: 'Kasir A', email: 'kasir@example.test', password: 'password-demo-123' }

test('data akun kasir valid', () => {
  assert.equal(validateAccount(account, true), null)
})
test('password pendek dan role dari browser ditolak', () => {
  assert.ok(validateAccount({ ...account, password: '123' }, true))
  assert.ok(validateAccount({ ...account, role: 'ADMIN' }, true))
})
test('password lebih dari 72 byte ditolak', () => {
  assert.ok(validateAccount({ ...account, password: 'é'.repeat(37) }, true))
})
test('ID transaksi hanya menerima integer positif', () => {
  assert.equal(validId('123'), true)
  assert.equal(validId('0 OR 1=1'), false)
})
test('filter tanggal memeriksa tanggal kalender dan rentang', () => {
  assert.equal(validateDateRange('2026-10-23', '2026-10-25'), null)
  assert.ok(validateDateRange('2026-02-30', undefined))
  assert.ok(validateDateRange('2026-10-25', '2026-10-23'))
  assert.ok(validateDateRange('2020-01-01', '2026-01-01'))
})
