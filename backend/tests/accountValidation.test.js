const test = require('node:test')
const assert = require('node:assert/strict')
const { validateAccount, validId } = require('../src/modules/admin/accountValidation')

const input = { name: 'Kasir Uji', email: 'kasir@example.test', password: 'password-uji-123' }

test('akun Kasir valid diterima', () => {
  assert.equal(validateAccount(input, true), null)
  assert.equal(validateAccount({ name: input.name, email: input.email }), null)
})

test('password pendek dan panjang di atas 72 byte ditolak', () => {
  assert.ok(validateAccount({ ...input, password: '123' }, true))
  assert.ok(validateAccount({ ...input, password: 'ab'.repeat(37) }, true))
})

test('role yang dikirim browser ditolak', () => {
  assert.ok(validateAccount({ ...input, role: 'ADMIN' }, true))
})

test('ID akun harus integer positif', () => {
  assert.equal(validId('2'), true)
  assert.equal(validId('0 OR 1=1'), false)
})
