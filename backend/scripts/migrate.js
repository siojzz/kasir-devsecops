require('dotenv').config()
const fs = require('node:fs')
const path = require('node:path')
const pool = require('../src/config/db')

async function main() {
  const client = await pool.connect()
  try {
    const migrations = [
      { file: '001_accounts.sql', check: "to_regclass('public.users')" },
      { file: '002_audit.sql', check: "to_regclass('audit.audit_events')" }
    ]
    for (const migration of migrations) {
      const status = await client.query(`SELECT ${migration.check} AS installed`)
      if (status.rows[0].installed) {
        console.log(`Lewati ${migration.file}: sudah ada`)
        continue
      }
      const sql = fs.readFileSync(
        path.resolve(__dirname, '../../database/migrations', migration.file), 'utf8'
      )
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query('COMMIT')
        console.log(`Migrasi ${migration.file} berhasil`)
      } catch (err) {
        await client.query('ROLLBACK')
        throw err
      }
    }
  } finally {
    client.release()
  }
}

main().catch(err => { console.error(err.message); process.exitCode = 1 })
  .finally(() => pool.end())
