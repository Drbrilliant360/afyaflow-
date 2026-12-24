import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { pickVoice, RATE, sentences, spokenLanguage, textLanguage } from './speech.ts'

const voice = (lang: string, localService = true, name = lang) => ({ lang, localService, name, default: false, voiceURI: name }) as SpeechSynthesisVoice
const all = { supported: true, en: true, sw: true }, on = { speech: true, speakEnglish: false }

describe('spoken instructions', () => {
  it('cuts text into sentences', () => {
    assert.deepEqual(sentences('Warm-up. Roll your shoulders slowly and breathe out as they drop.'), ['Warm-up.', 'Roll your shoulders slowly and breathe out as they drop.'])
    assert.deepEqual(sentences('  Stop!   Are you sure?  Yes  '), ['Stop!', 'Are you sure?', 'Yes'])
    assert.deepEqual(sentences(''), [])
    assert.deepEqual(sentences('   \n '), [])
  })
  it('cuts a long sentence at spaces, so no utterance runs long and no word is lost', () => {
    const long = Array.from({ length: 90 }, (_, i) => `word${i}`).join(' ') + '.'
    const parts = sentences(long)
    assert.ok(parts.length > 3)
    for (const p of parts) assert.ok(p.length <= 160, String(p.length))
    assert.equal(parts.join(' '), long)
    for (const p of sentences(long, 40)) assert.ok(p.length <= 40)
    // A single run with no space to cut at is still kept whole across its pieces.
    assert.equal(sentences('x'.repeat(400), 100).join(''), 'x'.repeat(400))
  })

  it('reads Kiswahili only with a Kiswahili voice', () => {
    assert.equal(pickVoice('sw', [voice('en-GB'), voice('en-US')]), null)
    assert.equal(pickVoice('sw', []), null)
    assert.equal(pickVoice('sw', [voice('en-GB'), voice('sw-KE'), voice('sw-TZ')])?.lang, 'sw-TZ')
    assert.equal(pickVoice('sw', [voice('sw'), voice('sw-KE')])?.lang, 'sw-KE')
    assert.equal(pickVoice('sw', [voice('sw_TZ')])?.lang, 'sw_TZ')
    assert.equal(pickVoice('sw', [voice('SW-tz')])?.lang, 'SW-tz')
    // Languages that merely start with the same letters are not Kiswahili.
    assert.equal(pickVoice('sw', [voice('sv-SE'), voice('swg')]), null)
  })
  it('prefers a British or East African English voice, and one kept on the device', () => {
    assert.equal(pickVoice('en', [voice('en-US'), voice('en-GB')])?.lang, 'en-GB')
    assert.equal(pickVoice('en', [voice('en-US'), voice('en-KE')])?.lang, 'en-KE')
    assert.equal(pickVoice('en', [voice('en-AU'), voice('fr-FR')])?.lang, 'en-AU')
    assert.equal(pickVoice('en', [voice('sw-TZ'), voice('fr-FR')]), null)
    assert.equal(pickVoice('en', [voice('en-GB', false, 'network'), voice('en-GB', true, 'local')])?.name, 'local')
    assert.equal(pickVoice('en', [voice('en-GB', false, 'network')])?.name, 'network')
  })

  it('speaks the language on screen when the device has a voice for it', () => {
    assert.deepEqual(spokenLanguage('en', on, all), { lang: 'en', noSwahili: false, noVoice: false })
    assert.deepEqual(spokenLanguage('sw', on, all), { lang: 'sw', noSwahili: false, noVoice: false })
  })
  it('never falls back to English for Kiswahili unless the person chose that', () => {
    const noSw = { supported: true, en: true, sw: false }
    assert.deepEqual(spokenLanguage('sw', on, noSw), { lang: null, noSwahili: true, noVoice: false })
    assert.deepEqual(spokenLanguage('sw', { speech: true, speakEnglish: true }, noSw), { lang: 'en', noSwahili: true, noVoice: false })
    // The choice means nothing while a Kiswahili voice is there, or when there is no English voice either.
    assert.equal(spokenLanguage('sw', { speech: true, speakEnglish: true }, all).lang, 'sw')
    assert.deepEqual(spokenLanguage('sw', { speech: true, speakEnglish: true }, { supported: true, en: false, sw: false }), { lang: null, noSwahili: true, noVoice: true })
    // English on screen is never read by a Kiswahili voice.
    assert.equal(spokenLanguage('en', on, { supported: true, en: false, sw: true }).lang, null)
  })
  it('speaks nothing when speech is off or the browser cannot speak', () => {
    assert.equal(spokenLanguage('en', { speech: false, speakEnglish: false }, all).lang, null)
    assert.deepEqual(spokenLanguage('sw', on, { supported: false, en: false, sw: false }), { lang: null, noSwahili: false, noVoice: false })
  })

  it('tells which language a clinician wrote in', () => {
    assert.equal(textLanguage('Sit tall. Straighten one knee slowly, hold two seconds, lower with control.', 'sw'), 'en')
    assert.equal(textLanguage('Shika kiti. Inua visigino polepole, kisha shusha taratibu. Acha ukihisi maumivu makali.', 'en'), 'sw')
    assert.equal(textLanguage('2 x 10', 'sw'), 'sw')
    assert.equal(textLanguage('2 x 10', 'en'), 'en')
  })
  it('has a slower rate that is slower', () => { assert.ok(RATE.slow < RATE.normal && RATE.normal === 1) })
})
