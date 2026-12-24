/** One error type for everything a client is allowed to see: `{ error, code }`. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly headers: Record<string, string>
  constructor(status: number, code: string, message: string, headers: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.code = code
    this.headers = headers
  }
}

export const badRequest = (message: string, code = 'validation_failed') => new ApiError(400, code, message)
export const unauthenticated = () => new ApiError(401, 'unauthenticated', 'Sign in to continue.')
export const forbidden = (code = 'forbidden', message = 'You do not have access to this.') => new ApiError(403, code, message)
export const notFound = (message = 'Not found.') => new ApiError(404, 'not_found', message)
export const conflict = (code: string, message: string) => new ApiError(409, code, message)
export const tooMany = (retryAfterSeconds: number, code = 'rate_limited', message = 'Too many requests. Try again later.') =>
  new ApiError(429, code, message, { 'Retry-After': String(Math.max(1, Math.ceil(retryAfterSeconds))) })
