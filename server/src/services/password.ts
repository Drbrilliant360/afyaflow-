/**
 * Password hashing and policy. Hashes are scrypt, stored as a self-describing
 * string `scrypt$N$r$p$salt$hash` (salt and hash in base64), so the cost can be
 * raised later and older hashes upgraded the next time their owner signs in.
 */
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto'

export interface ScryptParams { N: number; r: number; p: number }

/** About 60 ms and 32 MB per hash on the development machine. */
export const CURRENT: ScryptParams = { N: 2 ** 15, r: 8, p: 1 }
const KEY_BYTES = 64
const SALT_BYTES = 16

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

function derive(password: string, salt: Buffer, keyLength: number, o: ScryptParams): Promise<Buffer> {
  // scrypt needs 128 * N * r bytes; Node's default ceiling (32 MB) is exactly too small for N = 2^15.
  const options: ScryptOptions = { N: o.N, r: o.r, p: o.p, maxmem: 256 * o.N * o.r }
  return new Promise((resolve, reject) => { scrypt(password, salt, keyLength, options, (err, key) => { if (err) reject(err); else resolve(key) }) })
}

/** The same password typed on different keyboards must give the same bytes. */
const canonical = (password: string) => password.normalize('NFKC')

export async function hashPassword(password: string, params: ScryptParams = CURRENT): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const key = await derive(canonical(password), salt, KEY_BYTES, params)
  return `scrypt$${params.N}$${params.r}$${params.p}$${salt.toString('base64')}$${key.toString('base64')}`
}

interface Parsed extends ScryptParams { salt: Buffer; key: Buffer }

function parseHash(stored: string): Parsed | null {
  const part = stored.split('$')
  if (part.length !== 6 || part[0] !== 'scrypt') return null
  const N = Number(part[1]), r = Number(part[2]), p = Number(part[3])
  // Bounds keep a damaged row from asking for an absurd amount of memory.
  if (!Number.isInteger(N) || N < 2 || N > 2 ** 20 || (N & (N - 1)) !== 0) return null
  if (!Number.isInteger(r) || r < 1 || r > 32 || !Number.isInteger(p) || p < 1 || p > 16) return null
  const salt = Buffer.from(part[4], 'base64'), key = Buffer.from(part[5], 'base64')
  if (salt.length < 8 || key.length < 16) return null
  return { N, r, p, salt, key }
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const h = parseHash(stored)
  if (!h) return false
  const key = await derive(canonical(password), h.salt, h.key.length, h)
  return key.length === h.key.length && timingSafeEqual(key, h.key)
}

/** True when `stored` was made with weaker settings than today's. */
export function needsRehash(stored: string, params: ScryptParams = CURRENT): boolean {
  const h = parseHash(stored)
  return !h || h.N < params.N || h.r < params.r || h.p < params.p || h.key.length < KEY_BYTES || h.salt.length < SALT_BYTES
}

/**
 * A hash nobody knows the password of, made once when the server starts and with today's settings,
 * so that checking against it costs exactly what a real check costs.
 */
const dummy = hashPassword(randomBytes(18).toString('base64'))
dummy.catch(() => { /* reported by the sign-in that awaits it */ })

/**
 * Spends the time of a real check when there is no hash to check against
 * (unknown number, or an account with no password yet), so the answer takes as long either way.
 */
export async function burnPasswordCheck(password: string): Promise<void> {
  await verifyPassword(password, await dummy)
}

// The most-used passwords, plus the obvious ones for this app. Deliberately short: length does most of the work.
const COMMON = new Set([
  'password', 'password1', 'password12', 'password123', 'passw0rd', '12345678', '123456789', '1234567890', '0123456789', '87654321',
  '11111111', '00000000', '12341234', '11223344', 'qwertyui', 'qwerty123', 'qwertyuiop', '1q2w3e4r', 'abcd1234', 'abc12345',
  'iloveyou', 'sunshine', 'football', 'tanzania', 'afyaflow', 'afyaflow1', 'afyaflow123', 'nakupenda', 'karibu123', 'admin123',
])

export type PasswordProblem = 'too_short' | 'too_long' | 'is_phone' | 'too_common'

/** Length, not composition: 8 to 128 characters, not the phone number, not on the short list above. */
export function passwordProblem(password: string, phoneE164: string): PasswordProblem | null {
  const length = [...password].length
  if (length < PASSWORD_MIN) return 'too_short'
  if (length > PASSWORD_MAX) return 'too_long'
  const digits = password.replace(/[\s().+-]/g, '')
  if (/^\d+$/.test(digits)) {
    const full = phoneE164.replace(/^\+/, '')
    const national = full.startsWith('255') ? full.slice(3) : full
    if (digits === full || digits === national || digits === `0${national}`) return 'is_phone'
  }
  if (COMMON.has(canonical(password).toLowerCase())) return 'too_common'
  return null
}
