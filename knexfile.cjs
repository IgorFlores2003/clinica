require('dotenv').config({ path: '.env.db' })
module.exports = {
  client: 'pg',
  connection: { connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } },
  migrations: { directory: './db/migrations' },
  seeds: { directory: './db/seeds' },
}
