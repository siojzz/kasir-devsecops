// Validasi dilakukan sebelum menjalankan query database.
function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function validateDateRange(startDate, endDate) {
  if ((startDate !== undefined && !isDate(startDate)) ||
      (endDate !== undefined && !isDate(endDate))) return 'Tanggal tidak valid'
  if (startDate && endDate && startDate > endDate) return 'Rentang tanggal tidak valid'
  if (startDate && endDate && (Date.parse(endDate) - Date.parse(startDate)) / 86400000 > 366) {
    return 'Rentang laporan maksimal 366 hari'
  }
  return null
}

function validTransactionId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) &&
    BigInt(value) <= 9223372036854775807n
}

function validSearch(value) {
  return typeof value === 'string' && value.length <= 80 && !/[\u0000-\u001F\u007F]/.test(value)
}

module.exports = { isDate, validateDateRange, validTransactionId, validSearch }
