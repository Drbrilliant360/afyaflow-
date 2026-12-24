/**
 * Client for the API in /server. The session lives in an httpOnly cookie, so
 * every call sends credentials and never names an account: the server takes
 * identity from the session. The app is local-first: callers decide what to do
 * when the API or the network is unavailable (see `ApiError.unreachable`).
 */
const BASE = (import.meta.env?.VITE_API_URL as string | undefined) ?? '/api'

export class ApiError extends Error {
  /** HTTP status, or 0 when the request never got an answer. */
  readonly status: number
  /** Machine-readable reason from the API (`invalid_credentials`, `rate_limited`, ...). */
  readonly code: string
  readonly retryAfterSeconds: number | null
  constructor(status: number, code: string, message: string, retryAfterSeconds: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
  }
  /** No usable API: offline, server down, or no database configured. The app should carry on from local data. */
  get unreachable(): boolean {
    return this.status === 0 || this.code === 'database_not_configured' || this.code === 'no_api'
  }
  get unauthenticated(): boolean {
    return this.status === 401 && this.code === 'unauthenticated'
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, {
      method,
      credentials: 'include',
      headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    })
  } catch {
    throw new ApiError(0, 'network', 'The server could not be reached.')
  }
  if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T
  let payload: { error?: unknown; code?: unknown } = {}
  try { payload = (await res.json()) as typeof payload } catch { /* not JSON: a proxy or static host answered, not the API */ }
  const code = typeof payload.code === 'string' ? payload.code : res.status >= 500 || res.status === 404 ? 'no_api' : 'unknown'
  const retry = Number(res.headers.get('Retry-After'))
  throw new ApiError(res.status, code, typeof payload.error === 'string' ? payload.error : `${method} ${path} -> ${res.status}`, Number.isFinite(retry) && retry > 0 ? retry : null)
}

export const api = {
  get: <T>(p: string) => req<T>('GET', p),
  post: <T>(p: string, b?: unknown) => req<T>('POST', p, b),
  put: <T>(p: string, b: unknown) => req<T>('PUT', p, b),
  patch: <T>(p: string, b: unknown) => req<T>('PATCH', p, b),
  del: <T>(p: string) => req<T>('DELETE', p),
}

// ---- typed endpoints -------------------------------------------------------
export interface SessionUser { id: string; role: 'member' | 'clinician'; displayName?: string; demo?: boolean }
/** What registering and signing in answer. `contact` is the phone number with most digits hidden. */
export interface SignedIn { ok: true; created: boolean; user: SessionUser; onboarded: boolean; onboardingStep: number; contact: string }
export interface DataRequest { id: string; kind: 'copy' | 'correction' | 'deletion'; status: string }
/** A data request as listed. `local` marks one kept on this device only (no server session when it was made). */
export interface DataRequestEntry extends DataRequest { detail: string; createdAt: string; completedAt: string | null; local?: boolean }
export interface AccessLogEntry { action: string; resource: string; outcome: string; clinic: string; at: string }
/** A price report as stored. `local` marks one kept on this device only. Status stays 'unverified' until a reviewer changes it. */
export interface SavedPriceReport extends PriceReport { id: string; status: string; local?: boolean }
export interface PriceReport { ingredientId?: string; area: string; observedOn: string; quantity: string; price: number; source: string }
export interface ClinicAppointment { id: string; patientId: string; patient: string; date: string; time: string; format: 'In person' | 'Phone call'; availability: string; confirmation: 'proposed' | 'confirmed' | 'declined' }
export interface ClinicMessage { id: string; patientId: string; to: string; text: string; urgent: boolean; state: 'draft' | 'sent' | 'failed'; at: string; /** Kept on this device only: the server has not stored it. */ local?: boolean }

export const auth = {
  config: () => api.get<{ demoMode: boolean; signIn: 'phone_password'; passwordMin: number; passwordMax: number }>('/auth/config'),
  /** Refusals to expect: `phone_taken` (409), `weak_password` and `invalid_phone` (400), `rate_limited` (429). */
  register: (phone: string, password: string, lang: 'en' | 'sw') => api.post<SignedIn>('/auth/register', { phone, password, lang }),
  /** Refusals to expect: `invalid_credentials` (401), `too_many_attempts` (429, the number is locked for `retryAfterSeconds`), `rate_limited` (429). */
  login: (phone: string, password: string) => api.post<SignedIn>('/auth/login', { phone, password }),
  /** Ends the account's other sessions. `currentPassword` is left out only by an account that has no password yet. */
  changePassword: (currentPassword: string | undefined, newPassword: string) => api.post<{ ok: true; otherSessionsEnded: number }>('/auth/change-password', { currentPassword, newPassword }),
  demo: (as: 'asha' | 'neema' | 'clinician') => api.post<{ ok: true; user: SessionUser }>('/auth/demo', { as }),
  logout: () => api.post<void>('/auth/logout'),
  me: () => api.get<{ user: SessionUser; contact: string; hasPassword: boolean }>('/me'),
}

/** Data rights. `deleteAccount` erases the account on the server and cannot be undone. */
export const privacy = {
  request: (kind: DataRequest['kind'], detail?: string) => api.post<DataRequest>('/data-requests', { kind, detail }),
  list: () => api.get<{ requests: DataRequestEntry[] }>('/data-requests'),
  exportRecord: () => api.get<Record<string, unknown>>('/account/export'),
  deleteAccount: () => api.post<{ ok: true; deleted: true }>('/account/delete', { confirm: 'DELETE' }),
  accessLog: () => api.get<{ entries: AccessLogEntry[] }>('/access-log'),
}

export const prices = {
  report: (p: PriceReport) => api.post<{ id: string; status: 'unverified' }>('/price-reports', p),
  list: () => api.get<{ reports: SavedPriceReport[] }>('/price-reports'),
}

/** Clinic workspace. Every call needs a clinician session and the patient's active sharing. */
export const clinic = {
  patients: () => api.get<{ patients: { id: string; displayName: string; fields: string[]; reviewDate: string }[] }>('/clinic/patients'),
  patient: (id: string) => api.get<Record<string, unknown>>(`/clinic/patients/${encodeURIComponent(id)}`),
  appointments: () => api.get<{ appointments: ClinicAppointment[] }>('/clinic/appointments'),
  proposeAppointment: (a: Pick<ClinicAppointment, 'id' | 'patientId' | 'date' | 'time' | 'format'> & { availability?: string }) => api.post<{ ok: true }>('/clinic/appointments', a),
  updateAppointment: (id: string, p: Partial<Pick<ClinicAppointment, 'date' | 'time' | 'format' | 'availability' | 'confirmation'>>) => api.patch<void>(`/clinic/appointments/${encodeURIComponent(id)}`, p),
  messages: () => api.get<{ routine: ClinicMessage[]; urgent: ClinicMessage[] }>('/clinic/messages'),
  saveMessage: (m: Pick<ClinicMessage, 'id' | 'patientId' | 'text' | 'state'> & { urgent?: boolean }) => api.post<{ ok: true }>('/clinic/messages', m),
  /** Changes a message that has not been sent. */
  editMessage: (id: string, p: { text?: string; urgent?: boolean; state?: 'draft' | 'failed' }) => api.patch<void>(`/clinic/messages/${encodeURIComponent(id)}`, p),
  deleteMessage: (id: string) => api.del<void>(`/clinic/messages/${encodeURIComponent(id)}`),
  /** Sends a draft or retries a failed message. */
  sendMessage: (id: string) => api.post<{ ok: true; state: 'sent' }>(`/clinic/messages/${encodeURIComponent(id)}/send`),
}

/** The member's side of clinic follow-up: messages a clinic sent and appointments it proposed. */
export const care = {
  list: () => api.get<{ messages: ClinicMessage[]; appointments: ClinicAppointment[] }>('/care'),
  respond: (id: string, confirmation: 'confirmed' | 'declined') => api.patch<void>(`/appointments/${encodeURIComponent(id)}`, { confirmation }),
}

/** A receipt photo in private storage. `url` is a signed link that stops working after `urlExpiresInSeconds`. */
export interface Receipt { id: string; contentType: string; size: number; createdAt: string; url: string; urlExpiresInSeconds: number }
export const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
type SignedUpload = { method: 'POST'; url: string; fields: Record<string, string> } | { method: 'PUT'; url: string; headers: Record<string, string> }

export const receipts = {
  list: () => api.get<{ receipts: Receipt[]; maxBytes: number; maxCount: number }>('/uploads/receipts'),
  remove: (id: string) => api.del<void>(`/uploads/receipts/${encodeURIComponent(id)}`),
  /**
   * Three steps: the API signs an upload for this account, the browser sends the bytes straight to
   * storage (they never pass through the API), then the API confirms the object and lists it.
   */
  async upload(file: Blob): Promise<Receipt> {
    const signed = await api.post<{ id: string; upload: SignedUpload }>('/uploads/receipts', { contentType: file.type, size: file.size })
    const up = signed.upload
    let res: Response
    try {
      if (up.method === 'POST') {
        const form = new FormData()
        for (const [k, v] of Object.entries(up.fields)) form.append(k, v)
        form.append('file', file) // the file goes last: storage ignores fields after it
        res = await fetch(up.url, { method: 'POST', body: form })
      } else {
        res = await fetch(up.url, { method: 'PUT', headers: up.headers, body: file })
      }
    } catch {
      throw new ApiError(0, 'network', 'The photo could not be sent.')
    }
    if (!res.ok) throw new ApiError(res.status, 'upload_failed', 'Storage did not accept the photo.')
    return (await api.post<{ receipt: Receipt }>(`/uploads/receipts/${encodeURIComponent(signed.id)}/complete`)).receipt
  },
}

/** What POST /ask returned. `by: 'model'` marks words written by the language model; `rules` is fixed wording. */
export interface AskAnswer { kind: 'answer' | 'clarify' | 'restricted' | 'urgent'; text: string; lang: 'en' | 'sw'; by: 'rules' | 'model'; transcript?: string }
export interface AskQuestion { text?: string; image?: { mime: string; data: string }; audio?: { mime: string; data: string }; lang: 'en' | 'sw' }

/** The AI side of Ask (prototype). The photo and the voice note travel in the JSON body and are not stored. */
export const ask = {
  status: () => api.get<{ available: boolean; maxAudioSeconds: number; maxMediaBytes: number }>('/ask'),
  send: (q: AskQuestion) => api.post<AskAnswer>('/ask', q),
}
