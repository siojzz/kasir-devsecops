const { readFileSync } = require('node:fs')

function readSecret(name) {
  const value = process.env[name]
  const file = process.env[`${name}_FILE`]
  if (file && value !== undefined) {
    throw new Error(`Atur hanya ${name} atau ${name}_FILE`)
  }

  return file ? readFileSync(file, 'utf8').replace(/\r?\n$/, '') : value
}

module.exports = {
  databaseUrl: readSecret('DATABASE_URL'),
  csrfSecret: readSecret('CSRF_SECRET')
}
