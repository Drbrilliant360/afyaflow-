import 'dotenv/config'
import pg from 'pg'

export type Db = pg.Pool
export type Queryable = pg.Pool | pg.PoolClient

const LOCAL = /sslmode=disable|localhost|127\.0\.0\.1|\/var\/run|host=%2F/

/** Neon needs TLS; a local Postgres usually has none. */
export function createPool(url: string, max = 5): pg.Pool {
  const pool = new pg.Pool({ connectionString: url, max, ssl: LOCAL.test(url) ? undefined : { rejectUnauthorized: true } })
  // An idle client dropped by the server (Neon scales to zero) must not crash the process.
  pool.on('error', (err) => console.error('Postgres pool error:', err.message))
  return pool
}

const url = process.env.DATABASE_URL
/** null when DATABASE_URL is not set: the API then answers 503 and the web app runs on local data. */
export const pool: pg.Pool | null = url ? createPool(url) : null

export async function q<T extends pg.QueryResultRow = pg.QueryResultRow>(db: Queryable, text: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(text, params)).rows
}

export async function one<T extends pg.QueryResultRow = pg.QueryResultRow>(db: Queryable, text: string, params: unknown[] = []): Promise<T | undefined> {
  return (await db.query<T>(text, params)).rows[0]
}

/**
 * Inside a transaction: makes concurrent writers for the same account take
 * turns. Two quick replace-all requests would otherwise interleave their
 * delete and insert steps.
 */
export async function lockAccount(c: pg.PoolClient, accountId: string): Promise<void> {
  await c.query('select 1 from accounts where id = $1 for no key update', [accountId])
}

/** Runs `fn` in one transaction: commit on return, rollback on throw. */
export async function tx<T>(db: Db, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await db.connect()
  try {
    await c.query('begin')
    const out = await fn(c)
    await c.query('commit')
    return out
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}
