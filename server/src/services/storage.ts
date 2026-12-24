/**
 * Neon Object Storage for member uploads, through the Files SDK's `neon` adapter
 * (S3 API, path-style, SigV4). The bucket is private: the browser only ever gets a
 * short-lived signed URL, and Postgres holds the object key, never the bytes.
 * Routes depend on the small `ObjectStore` interface so tests can pass a fake.
 */
import { Files, FilesError } from 'files-sdk'
import { neon } from 'files-sdk/neon'
import type { StorageConfig } from '../config.ts'
import { ApiError } from '../lib/errors.ts'

/** Where the browser sends the file. A POST form carries a signed policy that fixes the key, type and size range. */
export type SignedUpload =
  | { method: 'POST'; url: string; fields: Record<string, string> }
  | { method: 'PUT'; url: string; headers: Record<string, string> }

export interface ObjectStore {
  signUpload: (key: string, o: { contentType: string; maxBytes: number; expiresInSeconds: number }) => Promise<SignedUpload>
  /** Size and type of a stored object, or null when there is none. */
  head: (key: string) => Promise<{ size: number; contentType: string } | null>
  viewUrl: (key: string, expiresInSeconds: number) => Promise<string>
  /** Removing a key that is not there is not an error. */
  remove: (key: string) => Promise<void>
}

/** Returns null when storage is not configured. Nothing is contacted until a route needs it. */
export function createObjectStore(storage: StorageConfig | null): ObjectStore | null {
  if (!storage) return null
  const files = new Files({
    adapter: neon({ bucket: storage.bucket, endpoint: storage.endpoint, region: storage.region, accessKeyId: storage.accessKeyId, secretAccessKey: storage.secretAccessKey }),
  })
  const missing = (e: unknown) => e instanceof FilesError && e.code === 'NotFound'
  /** A storage fault leaves as 502 `storage_upstream`; the log gets the error class only, never a key or URL. */
  const fault = (op: string, e: unknown): never => {
    console.error(`Object storage ${op} failed (${e instanceof FilesError ? e.code : e instanceof Error ? e.name : 'error'}).`)
    throw new ApiError(502, 'storage_upstream', 'File storage could not be reached just now.')
  }
  return {
    async signUpload(key, o) {
      // With maxSize the adapter returns a presigned POST whose policy enforces content-length-range and Content-Type.
      try {
        const s = await files.signedUploadUrl(key, { expiresIn: o.expiresInSeconds, contentType: o.contentType, maxSize: o.maxBytes, minSize: 1 })
        return s.method === 'POST' ? s : { method: 'PUT', url: s.url, headers: s.headers ?? {} }
      } catch (e) { return fault('sign', e) }
    },
    async head(key) {
      try { const i = await files.head(key); return { size: i.size, contentType: i.contentType } } catch (e) { if (missing(e)) return null; return fault('head', e) }
    },
    async viewUrl(key, expiresInSeconds) {
      try { return await files.url(key, { expiresIn: expiresInSeconds }) } catch (e) { return fault('url', e) }
    },
    async remove(key) {
      try { await files.delete(key) } catch (e) { if (!missing(e)) fault('delete', e) }
    },
  }
}

/** Best effort, for clean-up paths that must not fail the request. Returns how many could not be removed. */
export async function removeObjects(store: ObjectStore | null, keys: string[], why: string): Promise<number> {
  if (keys.length === 0) return 0
  if (!store) { console.error(`${why}: ${keys.length} stored object(s) left behind because object storage is not configured.`); return keys.length }
  const results = await Promise.allSettled(keys.map((k) => store.remove(k)))
  const failed = results.filter((r) => r.status === 'rejected').length
  // Counts only: an object key contains the account id.
  if (failed) console.error(`${why}: ${failed} of ${keys.length} stored object(s) could not be removed.`)
  return failed
}
