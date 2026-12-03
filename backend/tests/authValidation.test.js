const { test } = require('node:test')
const assert = require('node:assert/strict')
const { validateLogin } = require('../src/modules/auth/authValidation')

test('menolak email tidak valid dan password kosong', () => {
  const errors = validateLogin({
    email: 'bukan-email',
    password: ''
  })
  assert.ok(errors.email)
  assert.ok(errors.password)
})

test('menolak password lebih dari 72 byte', () => {
  const errors = validateLogin({
    email: 'admin@example.test',
    password: 'á'.repeat(37)
  })
  assert.ok(errors.password)
})

test('menerima input login dengan format benar', () => {
  assert.deepEqual(validateLogin({
    email: 'admin@example.test',
    password: 'contoh123'
  }), {})
})

test('menolak email lebih dari 254 byte', () => {
  const errors = validateLogin({
    email: 'a'.repeat(250) + '@example.test',
    password: 'contoh123'
  })
  assert.ok(errors.email)
})

test('menangani input null tanpa error', () => {
  const errors = validateLogin(null)
  assert.ok(errors.email)
  assert.ok(errors.password)
})
