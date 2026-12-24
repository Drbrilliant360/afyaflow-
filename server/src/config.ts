/** Runtime configuration, read once from the environment. */
export interface RateRule { max: number; windowMs: number }

export interface Config {
  env: 'production' | 'development' | 'test'
  port: number
  demoMode: boolean
  cookieName: string
  secureCookies: boolean
  sessionTtlMs: number
  clinicianSessionTtlMs: number
  /** Wrong passwords in a row before a number's sign-in is locked, and for how long. */
  maxLoginFailures: number
  lockoutMs: number
  /** Extra origins allowed to make state-changing requests (the request's own host always is). */
  allowedOrigins: string[]
  trustProxy: number | false
  bodyLimit: string
  rate: {
    api: RateRule
    loginPerPhone: RateRule
    loginPerIp: RateRule
    registerPerPhone: RateRule
    registerPerIp: RateRule
    changePasswordPerAccount: RateRule
    demoPerIp: RateRule
    uploadPerAccount: RateRule
    /** POST /ask, per account: a short burst limit and a daily one, both far below the general limiter. */
    askPerAccount: RateRule
    askPerAccountDaily: RateRule
  }
  /** Neon Object Storage for receipt photos. Null when its variables are absent: the upload routes answer 503. */
  storage: StorageConfig | null
  /** The language model behind POST /ask. Null when GEMINI_API_KEY is absent: the route answers 503 `ai_unavailable`. */
  ai: AiConfig | null
  /** Request limits for POST /ask, the only route that takes a photo or a voice note in its JSON body. */
  ask: AskLimits
}

export interface AiConfig {
  apiKey: string
  /** OpenAI-compatible base URL. Google's by default; any server that speaks the same API can stand in. */
  baseUrl: string
  model: string
  /** Tried in order when the first model is busy or over quota. */
  fallbackModels: string[]
  /** One budget for the whole call, fallbacks included. */
  timeoutMs: number
  maxOutputTokens: number
}

export interface AskLimits {
  /** JSON body limit for this route only (one photo and one voice note as base64). */
  bodyLimit: string
  maxTextChars: number
  /** Decoded size of the photo and of the voice note, each. */
  maxMediaBytes: number
  maxAudioSeconds: number
}

export interface StorageConfig {
  endpoint: string
  region: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  /** Largest receipt photo accepted, in bytes. Enforced by the storage service through the signed upload policy. */
  maxBytes: number
  /** Stored receipt photos allowed per account. */
  maxPerAccount: number
  uploadUrlTtlSeconds: number
  viewUrlTtlSeconds: number
}

const MIN = 60_000
const flag = (v: string | undefined) => v === 'true' || v === '1'

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const mode = env.NODE_ENV === 'production' ? 'production' : env.NODE_ENV === 'test' ? 'test' : 'development'
  const demoMode = flag(env.DEMO_MODE)
  if (demoMode && mode === 'production') console.warn('DEMO_MODE is on in production: anyone can open the fictional demo accounts.')
  const proxy = Number(env.TRUST_PROXY ?? 0)
  // Object storage is optional: without its variables the API still starts and the upload routes answer 503.
  const s3 = { endpoint: (env.AWS_ENDPOINT_URL_S3 ?? '').trim(), accessKeyId: (env.AWS_ACCESS_KEY_ID ?? '').trim(), secretAccessKey: (env.AWS_SECRET_ACCESS_KEY ?? '').trim() }
  const geminiKey = (env.GEMINI_API_KEY ?? '').trim()
  return {
    env: mode,
    port: Number(env.PORT ?? 8787),
    demoMode,
    cookieName: 'afya_session',
    secureCookies: mode === 'production',
    sessionTtlMs: 30 * 24 * 60 * MIN,
    clinicianSessionTtlMs: 12 * 60 * MIN,
    maxLoginFailures: 5,
    lockoutMs: 15 * MIN,
    allowedOrigins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    trustProxy: Number.isInteger(proxy) && proxy > 0 ? proxy : false,
    bodyLimit: '100kb',
    rate: {
      api: { max: 300, windowMs: MIN },
      loginPerPhone: { max: 10, windowMs: 10 * MIN },
      loginPerIp: { max: 30, windowMs: 10 * MIN },
      registerPerPhone: { max: 5, windowMs: 60 * MIN },
      registerPerIp: { max: 10, windowMs: 60 * MIN },
      changePasswordPerAccount: { max: 10, windowMs: 15 * MIN },
      demoPerIp: { max: 30, windowMs: 10 * MIN },
      uploadPerAccount: { max: 20, windowMs: 10 * MIN },
      askPerAccount: { max: 8, windowMs: MIN },
      askPerAccountDaily: { max: 100, windowMs: 24 * 60 * MIN },
    },
    storage: /^https?:\/\//.test(s3.endpoint) && s3.accessKeyId && s3.secretAccessKey
      ? { ...s3, region: (env.AWS_REGION ?? '').trim() || 'us-east-1', bucket: (env.STORAGE_BUCKET ?? '').trim() || 'uploads', maxBytes: 5 * 1024 * 1024, maxPerAccount: 20, uploadUrlTtlSeconds: 5 * 60, viewUrlTtlSeconds: 5 * 60 }
      : null,
    ai: geminiKey
      ? {
          apiKey: geminiKey,
          baseUrl: ((env.GEMINI_BASE_URL ?? '').trim() || 'https://generativelanguage.googleapis.com/v1beta/openai').replace(/\/+$/, ''),
          model: (env.GEMINI_MODEL ?? '').trim() || 'gemini-flash-lite-latest',
          // The free tier often answers 503 "high demand" for a moment, so a second small model is tried by default.
          fallbackModels: (env.GEMINI_FALLBACK_MODELS ?? (env.GEMINI_MODEL || env.GEMINI_BASE_URL ? '' : 'gemini-3.1-flash-lite')).split(',').map((m) => m.trim()).filter(Boolean),
          timeoutMs: 20_000,
          maxOutputTokens: 400,
        }
      : null,
    ask: { bodyLimit: '4500kb', maxTextChars: 1000, maxMediaBytes: 1_500_000, maxAudioSeconds: 30 },
  }
}
