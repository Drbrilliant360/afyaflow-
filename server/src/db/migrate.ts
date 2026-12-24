/**
 * Applies server/db/migrations/*.sql in name order, once each, recorded in schema_migrations.
 *   npm run db:migrate       schema only
 *   npm run db:seed          schema + fictional demo records
 * Works on an empty database and on one created by the first prototype's schema.sql.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type pg from 'pg'
import { pool } from './pool.ts'

const dir = (name: string) => fileURLToPath(new URL(`../../db/${name}`, import.meta.url))

/** Returns the names of the migrations applied by this call. */
export async function migrate(db: pg.Pool, log: (line: string) => void = () => {}): Promise<string[]> {
  const files = readdirSync(dir('migrations')).filter((f) => /^\d+_.+\.sql$/.test(f)).sort()
  const applied: string[] = []
  const c = await db.connect()
  try {
    // One migrator at a time, even if two deploys start together.
    await c.query('select pg_advisory_lock(727274001)')
    await c.query('create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())')
    const done = new Set((await c.query<{ name: string }>('select name from schema_migrations')).rows.map((r) => r.name))
    for (const file of files) {
      if (done.has(file)) continue
      // Each file commits together with its schema_migrations row, or not at all.
      await c.query('begin')
      try {
        await c.query(readFileSync(`${dir('migrations')}/${file}`, 'utf8'))
        await c.query('insert into schema_migrations (name) values ($1)', [file])
        await c.query('commit')
      } catch (e) {
        await c.query('rollback')
        throw new Error(`Migration ${file} failed: ${e instanceof Error ? e.message : String(e)}`)
      }
      applied.push(file)
      log(`Applied ${file}`)
    }
  } finally {
    await c.query('select pg_advisory_unlock(727274001)').catch(() => {})
    c.release()
  }
  return applied
}

export async function seed(db: pg.Pool): Promise<void> {
  await db.query(readFileSync(dir('seed.sql'), 'utf8'))
}

const isCli = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href
if (isCli) {
  if (!pool) {
    console.error('DATABASE_URL is not set. Copy .env.example to .env and paste your Neon connection string.')
    process.exit(1)
  }
  try {
    const applied = await migrate(pool, console.log)
    console.log(applied.length ? `Schema up to date (${applied.length} applied).` : 'Schema already up to date.')
    if (process.argv.includes('--seed')) {
      await seed(pool)
      console.log('Demo records seeded.')
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : e)
    process.exitCode = 1
  } finally {
    await pool.end()
  }
}
