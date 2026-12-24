/**
 * Small request validator. A schema is a function from unknown input to a typed
 * value; anything that does not fit throws a 400 naming the field.
 * Unknown object keys are dropped, never stored.
 */
import { ApiError } from './errors.ts'

export type Schema<T> = (input: unknown, path: string) => T
export type Infer<S> = S extends Schema<infer T> ? T : never

const fail = (path: string, why: string): never => {
  throw new ApiError(400, 'validation_failed', `${path || 'body'} ${why}`)
}

// Control characters other than tab and newline are never valid in stored text.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/

interface StrOpts { min?: number; max: number; pattern?: RegExp; trim?: boolean }

export const str = (o: StrOpts): Schema<string> => (input, path) => {
  if (typeof input !== 'string') return fail(path, 'must be text')
  const s = o.trim === false ? input : input.trim()
  if (CONTROL.test(s)) return fail(path, 'contains characters that are not allowed')
  if (s.length < (o.min ?? 0)) return fail(path, (o.min ?? 0) === 1 ? 'is required' : `must be at least ${o.min} characters`)
  if (s.length > o.max) return fail(path, `must be at most ${o.max} characters`)
  if (o.pattern && !o.pattern.test(s)) return fail(path, 'is not in the expected format')
  return s
}

export const int = (lo: number, hi: number): Schema<number> => (input, path) => {
  if (typeof input !== 'number' || !Number.isInteger(input)) return fail(path, 'must be a whole number')
  if (input < lo || input > hi) return fail(path, `must be between ${lo} and ${hi}`)
  return input
}

export const bool = (): Schema<boolean> => (input, path) => (typeof input === 'boolean' ? input : fail(path, 'must be true or false'))

export const oneOf = <const T extends readonly string[]>(values: T): Schema<T[number]> => (input, path) =>
  typeof input === 'string' && values.includes(input) ? (input as T[number]) : fail(path, `must be one of: ${values.join(', ')}`)

export const literal = <const T extends string>(value: T): Schema<T> => (input, path) => (input === value ? value : fail(path, `must be "${value}"`))

export const optional = <T>(s: Schema<T>): Schema<T | undefined> => (input, path) => (input === undefined ? undefined : s(input, path))
export const nullable = <T>(s: Schema<T>): Schema<T | null> => (input, path) => (input === null ? null : s(input, path))
/** Missing or null both become null. */
export const orNull = <T>(s: Schema<T>): Schema<T | null> => (input, path) => (input === null || input === undefined ? null : s(input, path))

export const array = <T>(item: Schema<T>, o: { max: number; min?: number }): Schema<T[]> => (input, path) => {
  if (!Array.isArray(input)) return fail(path, 'must be a list')
  if (input.length > o.max) return fail(path, `must have at most ${o.max} items`)
  if (input.length < (o.min ?? 0)) return fail(path, `must have at least ${o.min} items`)
  return input.map((v, i) => item(v, `${path}[${i}]`))
}

/** A list with no repeated value under `key`. */
export const uniqueBy = <T>(s: Schema<T[]>, key: (v: T) => string): Schema<T[]> => (input, path) => {
  const list = s(input, path)
  const seen = new Set<string>()
  for (const v of list) {
    const k = key(v)
    if (seen.has(k)) return fail(path, `contains "${k}" more than once`)
    seen.add(k)
  }
  return list
}

type Shape = Record<string, Schema<unknown>>
type ObjOf<S extends Shape> = { [K in keyof S]: Infer<S[K]> }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export const object = <S extends Shape>(shape: S): Schema<ObjOf<S>> => (input, path) => {
  if (!isRecord(input)) return fail(path, 'must be an object')
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(shape)) out[key] = shape[key](input[key], path ? `${path}.${key}` : key)
  return out as ObjOf<S>
}

/** Every key optional, at least one present. For PATCH bodies. */
export const partial = <S extends Shape>(shape: S): Schema<Partial<ObjOf<S>>> => (input, path) => {
  if (!isRecord(input)) return fail(path, 'must be an object')
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(shape)) if (input[key] !== undefined) out[key] = shape[key](input[key], path ? `${path}.${key}` : key)
  if (Object.keys(out).length === 0) return fail(path, 'has nothing to change')
  return out as Partial<ObjOf<S>>
}

/** Free-form JSON object (onboarding answers), bounded in size and depth. */
export const jsonObject = (maxBytes: number, maxDepth = 4): Schema<Record<string, unknown>> => (input, path) => {
  if (!isRecord(input)) return fail(path, 'must be an object')
  const depth = (v: unknown, d: number): boolean => d <= maxDepth && (typeof v !== 'object' || v === null || Object.values(v).every((x) => depth(x, d + 1)))
  if (!depth(input, 0)) return fail(path, 'is nested too deeply')
  const text = JSON.stringify(input)
  if (Buffer.byteLength(text) > maxBytes) return fail(path, 'is too large')
  if (CONTROL.test(text) || text.includes('\\u0000')) return fail(path, 'contains characters that are not allowed')
  return input
}

// ---- shared field types ----------------------------------------------------
/** Ids are chosen by the client: short, URL-safe. */
export const id = () => str({ min: 1, max: 40, pattern: /^[A-Za-z0-9_-]+$/ })
export const itemId = () => str({ min: 1, max: 80, pattern: /^[A-Za-z0-9_.:-]+$/ })
export const time = () => str({ max: 5, pattern: /^([01]\d|2[0-3]):[0-5]\d$/ })
export const timeOrEmpty = () => str({ max: 5, pattern: /^(([01]\d|2[0-3]):[0-5]\d)?$/ })
export const date = (): Schema<string> => (input, path) => {
  const s = str({ max: 10, pattern: /^\d{4}-\d{2}-\d{2}$/ })(input, path)
  const d = new Date(`${s}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return fail(path, 'is not a real date')
  return s
}
/** TZS, whole shillings. */
export const money = () => int(0, 100_000_000)

export function parse<T>(schema: Schema<T>, input: unknown): T {
  return schema(input, '')
}
