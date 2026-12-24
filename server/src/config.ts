/** Runtime configuration, read once from the environment. */
import { randomBytes } from 'node:crypto'

export interface RateRule { max: number; windowMs: number }

export interface Config {
  env: 'production' | 'development' | 'test'
  port: number
  authSecret: string
  /** Echo the one-time code in the API response. Never honoured in production. */
  devCodes: boolean
  demoMode: boolean
  cookieName: string
  secureCookies: boolean
  sessionTtlMs: number
  clinicianSessionTtlMs: number
  codeTtlMs: number
  maxCodeAttempts: number
  /** Extra origins allowed to make state-changing requests (the request's own host always is). */
  allowedOrigins: string[]
  trustProxy: number | false
  bodyLimit: string
  rate: {
    api: RateRule
    codeRequestPerContact: RateRule
    codeRequestPerIp: RateRule
    verifyPerContact: RateRule
    verifyPerIp: RateRule
    demoPerIp: RateRule
  }
  notify: { provider: 'console' | 'webhook'; webhookUrl: string; webhookToken: string }
}

const MIN = 60_000
const flag = (v: string | undefined) => v === 'true' || v === '1'

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const mode = env.NODE_ENV === 'production' ? 'production' : env.NODE_ENV === 'test' ? 'test' : 'development'
  let authSecret = env.AUTH_SECRET ?? ''
  if (authSecret.length < 32) {
    if (mode === 'production') throw new Error('AUTH_SECRET must be set to at least 32 random characters in production (openssl rand -hex 32).')
    // Development only: codes issued before a restart stop verifying. Sessions are unaffected.
    authSecret = randomBytes(32).toString('hex')
    if (mode === 'development') console.warn('AUTH_SECRET is not set: using a temporary secret for this run.')
  }
  const devCodes = flag(env.AUTH_DEV_CODES)
  if (devCodes && mode === 'production') console.warn('AUTH_DEV_CODES is ignored in production.')
  const demoMode = flag(env.DEMO_MODE)
  if (demoMode && mode === 'production') console.warn('DEMO_MODE is on in production: anyone can open the fictional demo accounts.')
  const provider = env.NOTIFY_PROVIDER === 'webhook' ? 'webhook' : 'console'
  const proxy = Number(env.TRUST_PROXY ?? 0)
  return {
    env: mode,
    port: Number(env.PORT ?? 8787),
    authSecret,
    devCodes: devCodes && mode !== 'production',
    demoMode,
    cookieName: 'afya_session',
    secureCookies: mode === 'production',
    sessionTtlMs: 30 * 24 * 60 * MIN,
    clinicianSessionTtlMs: 12 * 60 * MIN,
    codeTtlMs: 10 * MIN,
    maxCodeAttempts: 5,
    allowedOrigins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    trustProxy: Number.isInteger(proxy) && proxy > 0 ? proxy : false,
    bodyLimit: '100kb',
    rate: {
      api: { max: 300, windowMs: MIN },
      codeRequestPerContact: { max: 3, windowMs: 10 * MIN },
      codeRequestPerIp: { max: 10, windowMs: 10 * MIN },
      verifyPerContact: { max: 10, windowMs: 10 * MIN },
      verifyPerIp: { max: 30, windowMs: 10 * MIN },
      demoPerIp: { max: 30, windowMs: 10 * MIN },
    },
    notify: { provider, webhookUrl: env.NOTIFY_WEBHOOK_URL ?? '', webhookToken: env.NOTIFY_WEBHOOK_TOKEN ?? '' },
  }
}
