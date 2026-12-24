import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Camera, CircleCheck, LoaderCircle, RotateCw, TriangleAlert, X } from 'lucide-react'
import { useStore } from '../../store'
import { useT } from '../../lib/i18n'
import { isApiError, receipts as receiptsApi, RECEIPT_TYPES, type Receipt } from '../../lib/api'
import { Button, Meta, RowTitle } from '../../ui'

type Status = { is: 'idle' } | { is: 'uploading' } | { is: 'saved' } | { is: 'failed'; why: string; retry: boolean }
const ACCEPT = RECEIPT_TYPES.join(',')
/** Signed view links last five minutes; the list is re-read a little sooner while the page stays open. */
const REFRESH_MS = 4 * 60_000
/** Longest side of the stored photo. Enough to read a receipt, small enough for a slow connection. */
const MAX_SIDE = 1600

/**
 * Re-encodes a photo as a smaller JPEG before it leaves the device, which also drops the
 * location and camera details a phone embeds. If the browser cannot do it, the original is used.
 */
async function shrink(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const g = canvas.getContext('2d')
    if (!g) return file
    g.fillStyle = '#fff'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const out = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.82))
    return out && out.type === 'image/jpeg' && out.size > 0 ? out : file
  } catch {
    return file
  }
}

/** Receipt photos on the shopping list: private storage, listed only for the signed-in member. */
export default function ReceiptPhotos() {
  const t = useT()
  const online = useStore((s) => s.online)
  const signedIn = useStore((s) => s.sessionUser?.role === 'member')
  const [items, setItems] = useState<Receipt[]>([])
  const [maxBytes, setMaxBytes] = useState(5 * 1024 * 1024)
  /** `off`: this server has no file storage, so the control is not offered. */
  const [load, setLoad] = useState<'loading' | 'ready' | 'off' | 'error'>('loading')
  const [status, setStatus] = useState<Status>({ is: 'idle' })
  const [removing, setRemoving] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const last = useRef<File | null>(null)
  const can = signedIn && online

  const refresh = useCallback(async () => {
    try {
      const r = await receiptsApi.list()
      setItems(r.receipts)
      setMaxBytes(r.maxBytes)
      setLoad('ready')
    } catch (e) {
      setLoad(isApiError(e) && (e.code === 'storage_unavailable' || e.code === 'wrong_role') ? 'off' : 'error')
    }
  }, [])

  useEffect(() => {
    if (!can) return
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [can, refresh])

  const send = async (file: File) => {
    last.current = file
    if (!(RECEIPT_TYPES as readonly string[]).includes(file.type)) {
      setStatus({ is: 'failed', retry: false, why: t('Choose a JPEG, PNG or WebP photo.', 'Chagua picha ya JPEG, PNG au WebP.') })
      return
    }
    setStatus({ is: 'uploading' })
    try {
      const photo = await shrink(file)
      if (photo.size > maxBytes) {
        setStatus({ is: 'failed', retry: false, why: t(`That photo is larger than ${Math.round(maxBytes / (1024 * 1024))} MB. Choose a smaller one.`, `Picha hiyo inazidi MB ${Math.round(maxBytes / (1024 * 1024))}. Chagua ndogo zaidi.`) })
        return
      }
      const saved = await receiptsApi.upload(photo)
      setItems((list) => [saved, ...list.filter((x) => x.id !== saved.id)])
      last.current = null
      setStatus({ is: 'saved' })
    } catch (e) {
      const limit = isApiError(e) && e.code === 'upload_limit'
      setStatus({
        is: 'failed', retry: !limit,
        why: limit
          ? t('You have reached the number of photos you can keep. Remove one to add another.', 'Umefikia idadi ya picha unazoweza kuhifadhi. Ondoa moja ili uongeze nyingine.')
          : t('The photo was not saved.', 'Picha haijahifadhiwa.'),
      })
    }
  }
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = '' // the same file can be chosen again
    if (file) void send(file)
  }
  const remove = async (id: string) => {
    setRemoving(id)
    try {
      await receiptsApi.remove(id)
      setItems((list) => list.filter((x) => x.id !== id))
      setStatus({ is: 'idle' })
    } catch (e) {
      // Already gone on the server counts as removed.
      if (isApiError(e) && e.status === 404) setItems((list) => list.filter((x) => x.id !== id))
      else setStatus({ is: 'failed', retry: false, why: t('The photo was not removed. Try again.', 'Picha haijaondolewa. Jaribu tena.') })
    } finally {
      setRemoving(null)
    }
  }

  if (signedIn && online && load === 'off') return null

  return (
    <section aria-labelledby="receipt-photos" className="flex flex-col gap-step-2 border-t border-outline-variant pt-step-4 min-w-0">
      <RowTitle as="h3"><span id="receipt-photos">{t('Receipt photos', 'Picha za risiti')}</span></RowTitle>
      {!can ? (
        <Meta>{!signedIn
          ? t('Sign in to keep a photo of your receipt. Photos are stored with your account, not on this device.', 'Ingia ili kuhifadhi picha ya risiti yako. Picha huhifadhiwa kwenye akaunti yako, si kwenye kifaa hiki.')
          : t('You are offline. Receipt photos can be added and viewed when you reconnect.', 'Huna mtandao. Unaweza kuongeza na kuona picha za risiti ukirudi mtandaoni.')}</Meta>
      ) : (
        <>
          {items.length > 0 && (
            <ul className="flex flex-wrap gap-step-2" aria-label={t('Saved receipt photos', 'Picha za risiti zilizohifadhiwa')}>
              {items.map((r, n) => (
                <li key={r.id} className="relative w-[72px] h-[72px] shrink-0">
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="block w-full h-full rounded-control overflow-hidden border border-outline-variant bg-surface-container">
                    <img src={r.url} alt={t(`Receipt photo ${n + 1}, added ${r.createdAt.slice(0, 10)}`, `Picha ya risiti ${n + 1}, imeongezwa ${r.createdAt.slice(0, 10)}`)} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                  </a>
                  <button type="button" disabled={removing === r.id} onClick={() => { void remove(r.id) }} aria-label={t(`Remove receipt photo ${n + 1}`, `Ondoa picha ya risiti ${n + 1}`)}
                    className="pressable absolute -top-2 -right-2 w-7 h-7 rounded-full border border-outline-variant bg-surface text-on-surface flex items-center justify-center hover:bg-surface-container disabled:opacity-45 before:absolute before:-inset-2 before:content-['']">
                    <X className="w-4 h-4" strokeWidth={1.75} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input ref={input} type="file" accept={ACCEPT} onChange={pick} className="sr-only" tabIndex={-1} aria-hidden data-testid="receipt-file" />
          <Button variant="secondary" icon={Camera} disabled={status.is === 'uploading' || load === 'loading'} onClick={() => input.current?.click()}>{t('Add receipt photo', 'Ongeza picha ya risiti')}</Button>
          <div aria-live="polite" className="min-w-0">
            {status.is === 'uploading' && <p className="flex items-center gap-step-2 font-label text-label-meta text-on-surface-variant"><LoaderCircle className="w-4 h-4 shrink-0 animate-spin motion-reduce:animate-none" strokeWidth={1.75} aria-hidden />{t('Uploading photo…', 'Inapakia picha…')}</p>}
            {status.is === 'saved' && <p className="flex items-center gap-step-2 font-label text-label-meta text-on-surface-variant"><CircleCheck className="w-4 h-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />{t('Photo saved', 'Picha imehifadhiwa')}</p>}
            {status.is === 'failed' && (
              <div className="flex flex-col items-start gap-step-1">
                <p className="flex items-start gap-step-2 font-label text-label-meta text-danger"><TriangleAlert className="w-4 h-4 shrink-0 mt-[2px]" strokeWidth={1.75} aria-hidden /><span className="min-w-0">{status.why}</span></p>
                {status.retry && last.current && <Button size="sm" variant="secondary" icon={RotateCw} onClick={() => { if (last.current) void send(last.current) }}>{t('Retry', 'Jaribu tena')}</Button>}
              </div>
            )}
            {load === 'error' && status.is === 'idle' && (
              <div className="flex flex-col items-start gap-step-1">
                <p className="font-label text-label-meta text-on-surface-variant">{t('Your saved photos could not be loaded.', 'Picha zako zilizohifadhiwa hazikuweza kupakiwa.')}</p>
                <Button size="sm" variant="secondary" icon={RotateCw} onClick={() => { void refresh() }}>{t('Retry', 'Jaribu tena')}</Button>
              </div>
            )}
          </div>
          <Meta>{t(`JPEG, PNG or WebP, up to ${Math.round(maxBytes / (1024 * 1024))} MB. Photos are made smaller before they are sent.`, `JPEG, PNG au WebP, hadi MB ${Math.round(maxBytes / (1024 * 1024))}. Picha hupunguzwa ukubwa kabla ya kutumwa.`)}</Meta>
        </>
      )}
    </section>
  )
}
