/**
 * Thin client for the Neon-backed API in /server. Every call is best-effort:
 * the app keeps working from local state when the API or the network is unavailable.
 */
const BASE = (import.meta.env?.VITE_API_URL as string | undefined) ?? '/api'

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}`)
  return (res.status === 204 ? undefined : await res.json()) as T
}

export const api = {
  get: <T>(p: string) => req<T>('GET', p),
  post: <T>(p: string, b: unknown) => req<T>('POST', p, b),
  put: <T>(p: string, b: unknown) => req<T>('PUT', p, b),
  patch: <T>(p: string, b: unknown) => req<T>('PATCH', p, b),
  del: <T>(p: string) => req<T>('DELETE', p),
}
