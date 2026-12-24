/**
 * Turns what the speech recogniser heard into one of a few session commands. No browser APIs here,
 * so the table can be tested on its own. Anything that is not clearly a command is ignored.
 */
export type Intent = 'pause' | 'resume' | 'next' | 'repeat' | 'stop' | 'instructions' | 'louder' | 'quieter' | 'safety'

/** Words that mean the person may be hurt. Heard anywhere in a sentence, they pause the session. */
export const SAFETY_PHRASES = ['it hurts', 'that hurts', 'this hurts', 'hurts', 'hurt', 'pain', 'painful', 'help', 'help me', 'ouch', 'naumia', 'inauma', 'maumivu', 'msaada', 'nisaidie']

/** English and Kiswahili phrases for each command. Shown as written in the help panel. */
export const COMMANDS: Record<Exclude<Intent, 'safety'>, { en: string[]; sw: string[] }> = {
  pause: { en: ['pause', 'wait', 'hold on'], sw: ['sitisha', 'simama', 'subiri', 'ngoja'] },
  resume: { en: ['continue', 'resume', 'play', 'go on', 'carry on', 'start'], sw: ['endelea', 'anza', 'cheza'] },
  next: { en: ['next', 'next step', 'skip'], sw: ['inayofuata', 'mbele', 'hatua inayofuata', 'ruka'] },
  repeat: { en: ['repeat', 'replay', 'again', 'once more'], sw: ['rudia', 'tena', 'rudia tena'] },
  stop: { en: ['stop', 'finish', 'end', 'quit'], sw: ['maliza', 'acha', 'mwisho'] },
  instructions: { en: ['instructions', 'instruction', 'say that again', 'what do i do'], sw: ['maelekezo', 'maelezo', 'nifanyeje'] },
  louder: { en: ['louder', 'volume up', 'turn it up'], sw: ['ongeza sauti', 'sauti juu'] },
  quieter: { en: ['quieter', 'volume down', 'turn it down', 'softer'], sw: ['punguza sauti', 'sauti chini'] },
}

// Polite or filler words that may surround a command without changing it.
const FILLER = new Set(['please', 'ok', 'okay', 'now', 'the', 'a', 'to', 'it', 'session', 'exercise', 'music', 'step', 'afyaflow', 'afya', 'flow', 'hey', 'can', 'you', 'tafadhali', 'sasa', 'mazoezi', 'zoezi', 'muziki', 'hatua', 'basi', 'haya', 'sawa'])

/** Lower case, no accents or punctuation, single spaces. */
export const normalise = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()

const has = (words: string[], phrase: string) => {
  const p = phrase.split(' ')
  for (let i = 0; i + p.length <= words.length; i++) if (p.every((w, k) => words[i + k] === w)) return true
  return false
}
const TABLE: [string, Exclude<Intent, 'safety'>][] = (Object.entries(COMMANDS) as [Exclude<Intent, 'safety'>, { en: string[]; sw: string[] }][])
  .flatMap(([intent, p]) => [...p.en, ...p.sw].map((phrase): [string, Exclude<Intent, 'safety'>] => [phrase, intent]))
  // Longer phrases first, so "rudia tena" is not read as "tena" and "volume up" is not read as something shorter.
  .sort((a, b) => b[0].length - a[0].length)

/**
 * The command in a final transcript, or null. A safety phrase wins wherever it appears. Any other
 * command must be the whole utterance once filler words are dropped, so ordinary talk
 * ("we should stop by the shop") does nothing.
 */
export function parseCommand(transcript: string): Intent | null {
  const words = normalise(transcript).split(' ').filter(Boolean)
  if (!words.length) return null
  if (SAFETY_PHRASES.some((p) => has(words, p))) return 'safety'
  const core = words.filter((w) => !FILLER.has(w))
  // A phrase made only of filler-like words ("go on") still counts when said on its own.
  const said = (core.length ? core : words).join(' '), whole = words.join(' ')
  for (const [phrase, intent] of TABLE) if (said === phrase || whole === phrase) return intent
  return null
}
