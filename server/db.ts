import 'dotenv/config'
import pg from 'pg'

const url = process.env.DATABASE_URL
/** null when DATABASE_URL is not set: the API then answers 503 and the web app runs on local data. */
export const pool = url
  ? new pg.Pool({ connectionString: url, max: 5, ssl: /sslmode=disable|localhost|127\.0\.0\.1|\/var\/run|host=%2F/.test(url) ? undefined : { rejectUnauthorized: true } })
  : null

export async function q<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []) {
  if (!pool) throw new Error('DATABASE_URL is not set')
  return (await pool.query<T>(text, params)).rows
}
