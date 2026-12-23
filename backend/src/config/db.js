const { Pool } = require('pg')
const { databaseUrl } = require('./secrets')

const pool = new Pool({
  connectionString: databaseUrl,
  connectionTimeoutMillis: 5000
})

module.exports = pool
