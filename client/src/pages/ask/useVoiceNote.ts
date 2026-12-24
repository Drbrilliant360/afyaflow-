import { useCallback, useEffect, useRef, useState } from 'react'
import { toWav } from '../../lib/media'

export interface VoiceNote { wav: Blob; url: string; seconds: number }
export type VoiceState =
  | { is: 'idle' }
  | { is: 'asking' }
  | { is: 'recording'; seconds: number }
  | { is: 'preparing' }
  /** `denied`: the browser or the person refused the microphone. `nomic`: no microphone found. `failed`: the recording could not be read. */
  | { is: 'denied' } | { is: 'nomic' } | { is: 'failed' }

/**
 * Tap to record, tap to stop. Recording ends by itself at `maxSeconds`. The result is a 16 kHz mono
 * WAV handed to `onDone`; nothing is uploaded here. The microphone is released as soon as recording stops.
 */
export function useVoiceNote(maxSeconds: number, onDone: (note: VoiceNote) => void) {
  const [state, setState] = useState<VoiceState>({ is: 'idle' })
  const rec = useRef<MediaRecorder | null>(null)
  const timer = useRef(0)
  const asking = useRef(false)
  const keep = useRef(true)
  const done = useRef(onDone)
  done.current = onDone

  const release = useCallback(() => {
    window.clearInterval(timer.current)
    const r = rec.current
    rec.current = null
    if (r) { r.ondataavailable = null; r.onstop = null; if (r.state !== 'inactive') r.stop(); r.stream.getTracks().forEach((t) => t.stop()) }
  }, [])
  useEffect(() => { keep.current = true; return () => { keep.current = false; release() } }, [release])

  const stop = useCallback(() => {
    window.clearInterval(timer.current)
    if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
  }, [])

  const start = useCallback(async () => {
    // One request at a time: a second press while the browser is still asking for the microphone does nothing.
    if (rec.current || asking.current) return
    asking.current = true
    setState({ is: 'asking' })
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (e) {
      const name = e instanceof DOMException ? e.name : ''
      if (keep.current) setState({ is: name === 'NotFoundError' || name === 'OverconstrainedError' ? 'nomic' : 'denied' })
      return
    } finally {
      asking.current = false
    }
    if (!keep.current) { stream.getTracks().forEach((t) => t.stop()); return }
    const chunks: Blob[] = []
    let r: MediaRecorder
    try { r = new MediaRecorder(stream) } catch { stream.getTracks().forEach((t) => t.stop()); setState({ is: 'failed' }); return }
    rec.current = r
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    r.onstop = () => {
      window.clearInterval(timer.current)
      stream.getTracks().forEach((t) => t.stop())
      rec.current = null
      if (!keep.current) return
      setState({ is: 'preparing' })
      toWav(new Blob(chunks, { type: r.mimeType || 'audio/webm' }), maxSeconds)
        .then(({ wav, seconds }) => {
          if (!keep.current) return
          if (seconds < 0.5) { setState({ is: 'failed' }); return }
          done.current({ wav, url: URL.createObjectURL(wav), seconds })
          setState({ is: 'idle' })
        })
        .catch(() => { if (keep.current) setState({ is: 'failed' }) })
    }
    const began = Date.now()
    r.start()
    setState({ is: 'recording', seconds: 0 })
    timer.current = window.setInterval(() => {
      const seconds = (Date.now() - began) / 1000
      if (seconds >= maxSeconds) { stop(); return }
      setState({ is: 'recording', seconds: Math.floor(seconds) })
    }, 250)
  }, [maxSeconds, stop])

  return { state, start, stop }
}
