function validateAccount(data, isNew = false) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'Data akun tidak valid'
  if (typeof data.name !== 'string' || data.name.trim().length < 2 || data.name.trim().length > 120) {
    return 'Nama kasir harus 2–120 karakter'
  }
  if (typeof data.email !== 'string' || data.email.trim().length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
    return 'Format email tidak valid'
  }
  if (isNew && (typeof data.password !== 'string' || data.password.length < 8 ||
      Buffer.byteLength(data.password, 'utf8') > 72)) {
    return 'Password harus minimal 8 karakter dan maksimal 72 byte UTF-8'
  }
  const allowed = isNew ? ['name', 'email', 'password'] : ['name', 'email']
  if (Object.keys(data).some(key => !allowed.includes(key))) {
    return 'Kolom yang dikirim tidak diizinkan'
  }
  return null
}

function validId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value)
}

module.exports = { validateAccount, validId }
