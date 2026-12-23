
function validateLogin(data = {}) {
  const errors = {}

  const email = typeof data?.email === 'string'
    ? data.email.trim()
    : ''

  const password = typeof data?.password === 'string'
    ? data.password
    : ''

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  if (!email) {
    errors.email = 'Email wajib diisi'
  } else if (Buffer.byteLength(email, 'utf8') > 254) {
    errors.email = 'Email maksimal 254 byte'
  } else if (!emailRegex.test(email)) {
    errors.email = 'Format email tidak valid'
  }

  if (!password) {
    errors.password = 'Password wajib diisi'
  } else if (Buffer.byteLength(password, 'utf8') > 72) {
    errors.password = 'Password maksimal 72 byte'
  }

  return errors
}

module.exports = { validateLogin }
