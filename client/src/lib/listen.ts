/**
 * Voice control through the browser's speech recognition, where it exists (Chrome, Edge and
 * Safari; not Firefox). In Chrome the browser sends the audio to its own speech service.
 * AfyaFlow only ever sees the text of what was recognised, and keeps none of it.
 */
import type { Lang } from './i18n'

interface Result { isFinal: boolean; 0: { transcript: string } }
interface RecEvent { resultIndex: number; results: ArrayLike<Result> }
interface Rec {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number
  onresult: ((e: RecEvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null
  start: () => void; stop: () => void; abort: () => void
}
type RecCtor = new () => Rec
const ctor = (): RecCtor | undefined => {
  if (typeof window === 'undefined') return undefined
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const listenSupported = () => !!ctor()

/** `english`: the recogniser has no Kiswahili, so it is listening for the English commands instead. */
export type ListenState = { mic: 'off' | 'listening' | 'blocked' | 'failed'; english: boolean }

export class Listener {
  private rec: Rec | null = null
  private wanted = false
  private english = false
  private since = 0
  private quick = 0

  constructor(private onHeard: (transcript: string) => void, private onState: (s: ListenState) => void) {}

  start(lang: Lang) {
    const C = ctor()
    if (!C) return
    this.stop()
    this.wanted = true; this.english = lang === 'en' ? false : this.english
    this.open(C, lang === 'sw' && !this.english ? 'sw-TZ' : 'en-US')
  }
  /** Turns the microphone off at once. */
  stop() {
    this.wanted = false
    const r = this.rec
    this.rec = null
    if (r) { r.onresult = r.onerror = r.onend = null; try { r.abort() } catch { /* already stopped */ } }
    this.onState({ mic: 'off', english: this.english })
  }

  private open(C: RecCtor, code: string) {
    const r = new C()
    r.lang = code; r.continuous = true; r.interimResults = false; r.maxAlternatives = 1
    r.onresult = (e) => {
      this.quick = 0
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) this.onHeard(e.results[i][0].transcript)
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { this.wanted = false; this.rec = null; this.onState({ mic: 'blocked', english: this.english }) }
      else if (e.error === 'language-not-supported' && code !== 'en-US') { this.english = true; r.onend = null; this.rec = null; if (this.wanted) this.open(C, 'en-US') }
      else if (e.error === 'audio-capture' || e.error === 'network') { this.wanted = false; this.rec = null; this.onState({ mic: 'failed', english: this.english }) }
      // 'no-speech' and 'aborted' are ordinary: the recogniser ends and is started again below.
    }
    // Browsers end recognition after a silence. While voice control is on, it is started again. Recognition
    // that ends as soon as it starts, several times running, is not working, and is given up on.
    r.onend = () => {
      if (!this.wanted || this.rec !== r) return
      this.quick = Date.now() - this.since < 1000 ? this.quick + 1 : 0
      if (this.quick > 5) { this.wanted = false; this.rec = null; this.onState({ mic: 'failed', english: this.english }); return }
      window.setTimeout(() => { if (this.wanted && this.rec === r) try { this.since = Date.now(); r.start() } catch { /* still stopping */ } }, 250)
    }
    this.rec = r
    try { this.since = Date.now(); r.start(); this.onState({ mic: 'listening', english: this.english }) } catch { this.rec = null; this.wanted = false; this.onState({ mic: 'failed', english: this.english }) }
  }
}
