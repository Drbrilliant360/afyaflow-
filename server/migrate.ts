import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { pool } from './db.ts'

const file = (name: string) => readFileSync(fileURLToPath(new URL(`../db/${name}`, import.meta.url)), 'utf8')

if (!pool) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env and paste your Neon connection string.')
  process.exit(1)
}
await pool.query(file('schema.sql'))
console.log('Schema applied.')
if (process.argv.includes('--seed')) {
  await pool.query(file('seed.sql'))
  console.log('Demo records seeded.')
}
await pool.end()
