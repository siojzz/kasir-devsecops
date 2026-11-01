require('dotenv').config()
const { createInterface } = require('node:readline/promises')
const bcrypt = require('bcrypt')
const pool = require('../src/config/db')

function readHiddenPassword(prompt) {
  if (!process.stdin.isTTY) {
    return Promise.reject(new Error('Jalankan script melalui terminal interaktif'))
  }

  return new Promise((resolve, reject) => {
    let value = ''
    const input = process.stdin
    const previousRaw = input.isRaw
    process.stdout.write(prompt)
    input.setRawMode(true)
    input.resume()
    input.setEncoding('utf8')

    function finish() {
      input.removeListener('data', onData)
      input.setRawMode(Boolean(previousRaw))
      input.pause()
      process.stdout.write('\n')
    }

    function onData(keys) {
      for (const key of keys) {
        if (key === '\u0003') {
          finish()
          reject(new Error('Dibatalkan'))
          return
        }
        if (key === '\r' || key === '\n') {
          finish()
          resolve(value)
          return
        }
        if (key === '\u007f' || key === '\b') {
          value = value.slice(0, -1)
        } else if (key >= ' ' && key !== '\u007f') {
          value += key
        }
      }
    }

    input.on('data', onData)
  })
}

async function main() {
  const reader = createInterface({ input: process.stdin, output: process.stdout })
  const name = (await reader.question('Nama Admin: ')).trim()
  const email = (await reader.question('Email Admin: ')).trim().toLowerCase()
  reader.close()

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Nama atau email tidak valid')
  }

  const password = await readHiddenPassword('Password Admin (tidak ditampilkan): ')
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('Password harus 8 karakter atau lebih dan maksimal 72 byte UTF-8')
  }

  const hash = await bcrypt.hash(password, 12)
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'ADMIN')`,
    [name, email, hash]
  )
  console.log('Akun Admin berhasil dibuat')
}

main().catch((error) => {
  console.error(error.code === '23505' ? 'Email sudah terdaftar' : error.message)
  process.exitCode = 1
}).finally(() => pool.end())
