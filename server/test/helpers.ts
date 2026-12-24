/** Test harness: a throwaway database per test file, the real app on a random port, and a cookie-keeping client. */
import { randomBytes } from 'node:crypto'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import pg from 'pg'
import { createApp, type AppDeps } from '../src/app.ts'
import { loadConfig, type Config } from '../src/config.ts'
import { migrate, seed } from '../src/db/migrate.ts'

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL
if (!ADMIN_URL) throw new Error('Tests need a real Postgres: set TEST_DATABASE_URL (or DATABASE_URL). A scratch database is created and dropped for each test file.')

export interface TestDb { pool: pg.Pool; name: string; drop: () => Promise<void> }

export async function createTestDb(): Promise<TestDb> {
  const name = `afya_test_${randomBytes(6).toString('hex')}`
  const admin = new pg.Client({ connectionString: ADMIN_URL })
  await admin.connect()
  await admin.query(`create database ${name}`)
  await admin.end()
  const url = new URL(ADMIN_URL as string)
  url.pathname = `/${name}`
  const pool = new pg.Pool({ connectionString: url.toString(), max: 5 })
  return {
    pool, name,
    async drop() {
      await pool.end()
      const a = new pg.Client({ connectionString: ADMIN_URL })
      await a.connect()
      await a.query(`drop database if exists ${name} with (force)`)
      await a.end()
    },
  }
}

export interface Reply<T = Record<string, unknown>> { status: number; body: T; headers: Headers }

/** A browser stand-in: keeps the session cookie between calls. */
export class Client {
  cookie = ''
  readonly base: string
  constructor(base: string) { this.base = base }
  async call<T = Record<string, unknown>>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply<T>> {
    const res = await fetch(this.base + path, {
      method,
      headers: { ...(method === 'GET' ? {} : { 'Content-Type': 'application/json' }), ...(this.cookie ? { Cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    })
    const set = res.headers.get('set-cookie')
    if (set) {
      const pair = set.split(';')[0]
      this.cookie = pair.endsWith('=') ? '' : pair
    }
    const text = await res.text()
    return { status: res.status, body: (text ? JSON.parse(text) : {}) as T, headers: res.headers }
  }
  get = <T = Record<string, unknown>>(p: string) => this.call<T>('GET', p)
  post = <T = Record<string, unknown>>(p: string, b: unknown = {}) => this.call<T>('POST', p, b)
  put = <T = Record<string, unknown>>(p: string, b: unknown) => this.call<T>('PUT', p, b)
  patch = <T = Record<string, unknown>>(p: string, b: unknown) => this.call<T>('PATCH', p, b)
  del = <T = Record<string, unknown>>(p: string) => this.call<T>('DELETE', p)
}

export interface Harness {
  db: pg.Pool
  config: Config
  client: () => Client
  /** Returns a fresh signed-in client: registers the number, or logs in when it already has an account. */
  signIn: (phone: string, password?: string) => Promise<Client>
  /** Moves the clock used for sign-in lockouts forward. */
  advance: (ms: number) => void
  demo: (as: 'asha' | 'neema' | 'clinician') => Promise<Client>
  close: () => Promise<void>
}

/** `deps` swaps object storage or the language model for a fake. Left out, each is absent, as on a server without its variables. */
/** The password `signIn` uses unless told otherwise. */
export const PASSWORD = 'mango-tree-42'

export async function start(overrides: Partial<Config> = {}, deps: Pick<AppDeps, 'store' | 'ai'> = {}): Promise<Harness> {
  const tdb = await createTestDb()
  await migrate(tdb.pool)
  await seed(tdb.pool)
  const base0 = loadConfig({ NODE_ENV: 'test', DEMO_MODE: 'true' })
  // Every test request comes from 127.0.0.1, so the per-IP limits are lifted here; the per-number ones stay real.
  const roomy = { max: 100_000, windowMs: 60_000 }
  const config: Config = { ...base0, rate: { ...base0.rate, api: roomy, loginPerIp: roomy, registerPerIp: roomy, demoPerIp: roomy }, ...overrides }
  let offset = 0
  const app = createApp({ db: tdb.pool, config, serveStatic: false, store: null, ai: null, now: () => Date.now() + offset, ...deps })
  const server: Server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
  const client = () => new Client(base)
  return {
    db: tdb.pool, config, client,
    advance(ms) { offset += ms },
    async signIn(phone, password = PASSWORD) {
      const c = client()
      const r = await c.post('/auth/register', { phone, password })
      if (r.status === 201) return c
      if (r.status !== 409) throw new Error(`register -> ${r.status} ${JSON.stringify(r.body)}`)
      const v = await c.post('/auth/login', { phone, password })
      if (v.status !== 200) throw new Error(`login -> ${v.status} ${JSON.stringify(v.body)}`)
      return c
    },
    async demo(as) {
      const c = client()
      const r = await c.post('/auth/demo', { as })
      if (r.status !== 200) throw new Error(`demo -> ${r.status} ${JSON.stringify(r.body)}`)
      return c
    },
    async close() {
      await new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections() })
      await tdb.drop()
    },
  }
}

export const count = async (db: pg.Pool, sql: string, params: unknown[] = []) => Number((await db.query<{ n: string }>(`select count(*) as n from ${sql}`, params)).rows[0].n)
