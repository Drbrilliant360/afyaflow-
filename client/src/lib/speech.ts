/**
 * Spoken instructions through the browser's own text-to-speech. No audio files and no network
 * calls of ours; which voices exist, and how they sound, depends on the device.
 */
import { useEffect, useState } from 'react'
import type { Lang } from './i18n'

const synth = (): SpeechSynthesis | null => (typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window ? window.speechSynthesis : null)
export const speechSupported = () => !!synth()

/** The best installed voice for a language, or null when the device has none for it. */
export function pickVoice(lang: Lang, voices: SpeechSynthesisVoice[] = synth()?.getVoices() ?? []): SpeechSynthesisVoice | null {
  const code = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase()
  const order = lang === 'sw' ? ['sw-tz', 'sw-ke', 'sw'] : ['en-gb', 'en-ke', 'en-tz', 'en-za', 'en-us', 'en']
  for (const want of order) {
    const found = voices.filter((v) => (want.includes('-') ? code(v) === want : code(v).split('-')[0] === want))
    // A voice stored on the device keeps working offline.
    if (found.length) return found.find((v) => v.localService) ?? found[0]
  }
  return null
}

/** Whether there is a voice for each language. Voices often arrive a moment after the page loads. */
export function useVoices() {
  const read = () => ({ supported: speechSupported(), en: !!pickVoice('en'), sw: !!pickVoice('sw') })
  const [v, setV] = useState(read)
  useEffect(() => {
    const s = synth()
    if (!s) return
    const on = () => setV((old) => { const now = read(); return now.en === old.en && now.sw === old.sw && now.supported === old.supported ? old : now })
    s.addEventListener?.('voiceschanged', on)
    on()
    // Not every browser announces its voices: look once more after they have had time to load.
    const later = window.setTimeout(on, 1500)
    return () => { s.removeEventListener?.('voiceschanged', on); window.clearTimeout(later) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return v
}

/** Sentences, kept short: Chrome stops an utterance that runs past about fifteen seconds. */
export function sentences(text: string, max = 160): string[] {
  const out: string[] = []
  for (const s of text.replace(/\s+/g, ' ').trim().match(/[^.!?]+[.!?]*\s*/g) ?? []) {
    let rest = s.trim()
    while (rest.length > max) {
      const cut = rest.lastIndexOf(' ', max)
      out.push(rest.slice(0, cut > 0 ? cut : max)); rest = rest.slice(cut > 0 ? cut + 1 : max)
    }
    if (rest) out.push(rest)
  }
  return out
}

type Listener = (speaking: boolean) => void
class Speaker {
  /** True from the first word until the last sentence ends or is cancelled. */
  speaking = false
  /** The words being said now, or said last. */
  text = ''
  private turn = 0
  private timer = 0
  private watchdog = 0
  private listeners = new Set<Listener>()
  constructor() { if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.cancel() }) }

  /**
   * Says `text`, replacing anything still being said, so two instructions never overlap.
   * `onEnd` is called if it is said to the end, and not if something cuts it off.
   */
  speak(text: string, lang: Lang, rate: number, onEnd?: () => void) {
    const s = synth(), voice = pickVoice(lang)
    this.cancel()
    if (!s || !voice || !text.trim() || document.visibilityState === 'hidden') return false
    const turn = this.turn, parts = sentences(text)
    const finish = (whole: boolean) => { if (turn !== this.turn) return; this.turn++; window.clearTimeout(this.watchdog); this.set(false); if (whole) onEnd?.() }
    this.text = text
    this.set(true)
    // Chrome can drop an utterance queued in the same breath as cancel().
    this.timer = window.setTimeout(() => {
      parts.forEach((part, i) => {
        const u = new SpeechSynthesisUtterance(part)
        u.voice = voice; u.lang = voice.lang; u.rate = rate
        u.onend = () => { if (i === parts.length - 1) finish(true) }
        u.onerror = () => finish(false)
        s.speak(u)
      })
    }, 60)
    // Some browsers never report the end of an utterance. Speech is then taken to be over after a generous
    // allowance for its length, so the music comes back up and voice commands are listened to again.
    this.watchdog = window.setTimeout(() => finish(false), 4000 + (text.length * 140) / rate)
    return true
  }
  cancel() {
    this.turn++
    window.clearTimeout(this.timer); window.clearTimeout(this.watchdog)
    synth()?.cancel()
    this.set(false)
  }
  /** Told when speech starts and stops, e.g. to lower the music. Returns the way to stop listening. */
  onChange(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  private set(on: boolean) { if (this.speaking === on) return; this.speaking = on; this.listeners.forEach((fn) => fn(on)) }
}
export const speaker = new Speaker()

/**
 * Which language instructions are spoken in right now, from the person's settings and the voices
 * on this device. `lang` is null when nothing will be spoken; `noSwahili` says the reason is a
 * missing Kiswahili voice, which the screen must say rather than quietly reading in English.
 */
export function spokenLanguage(app: Lang, prefs: { speech: boolean; speakEnglish: boolean }, voices: { supported: boolean; en: boolean; sw: boolean }): { lang: Lang | null; noSwahili: boolean; noVoice: boolean } {
  const noSwahili = voices.supported && app === 'sw' && !voices.sw
  const able: Lang | null = !voices.supported ? null : app === 'en' ? (voices.en ? 'en' : null) : voices.sw ? 'sw' : prefs.speakEnglish && voices.en ? 'en' : null
  return { lang: prefs.speech ? able : null, noSwahili, noVoice: voices.supported && !voices.en && !voices.sw }
}
export const RATE = { slow: 0.8, normal: 1 } as const

/** Stamped by the player when it saves a session, so the screen that follows can say "Session saved" once. */
export const handoff = { savedAt: 0 }

const SW_WORDS = new Set('na ya wa kwa ni la za cha au kisha hadi kila bila kama polepole taratibu mguu miguu goti magoti kiti simama keti shika inua shusha nyoosha tembea pumzika acha ukihisi maumivu makali mara sekunde dakika upande yako wako chako vidole mikono mkono'.split(' '))
const EN_WORDS = new Set('the and your you with of to if a an on at in for then each one two slowly hold stop feel sharp pain side seconds minutes chair knee walk rest lower rise sit stand tall pace level ground'.split(' '))
/**
 * Whether free text (a clinician's own instructions) reads as English or Kiswahili, by counting
 * everyday words. Used to choose a voice that can pronounce it; `fallback` decides a tie.
 */
export function textLanguage(text: string, fallback: Lang): Lang {
  let en = 0, sw = 0
  for (const w of text.toLowerCase().split(/[^a-z']+/)) { if (EN_WORDS.has(w)) en++; else if (SW_WORDS.has(w)) sw++ }
  return en === sw ? fallback : en > sw ? 'en' : 'sw'
}
