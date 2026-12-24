import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { loadConfig, type AiConfig, type Config } from '../src/config.ts'
import { mp3Seconds, parseEnvelope, wavSeconds } from '../src/routes/ask.ts'
import { AiError, createGeminiClient, type AiClient, type AiRequest } from '../src/services/ai.ts'
import { asksCareChange, isWarningSign, namesContact, screenAnswer, screenQuestion } from '../../shared/safety.ts'
import { count, start, type Client, type Harness } from './helpers.ts'

/** A stand-in model: records every request and answers with whatever the test queued. */
function fakeAi() {
  const calls: AiRequest[] = []
  let next: string | Error = '{"kind":"answer","text":"Drink water through the day.","transcript":""}'
  const ai: AiClient = {
    async complete(req) {
      calls.push(req)
      if (next instanceof Error) throw next
      return { text: next, model: 'fake', promptTokens: 1, completionTokens: 1 }
    },
  }
  return { ai, calls, answer: (v: string | Error | Record<string, unknown>) => { next = typeof v === 'string' || v instanceof Error ? v : JSON.stringify(v) } }
}

const b64 = (bytes: number[] | Buffer, pad = 0) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(pad)]).toString('base64')
const JPEG = b64([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46], 64)
const PNG = b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 64)
const WEBP = b64(Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1'), 64)
/** MPEG-2 Layer III frames of silence: 16 kHz mono at 32 kbit/s, so 144 bytes and 36 ms each. */
const mp3 = (seconds: number, id3 = false): string => {
  const frame = Buffer.alloc(144)
  frame.set([0xff, 0xf3, 0x48, 0xc4])
  const frames = Buffer.concat(Array.from({ length: Math.round(seconds / 0.036) }, () => frame))
  return Buffer.concat([id3 ? Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 20, ...new Array<number>(20).fill(0)]) : Buffer.alloc(0), frames]).toString('base64')
}
const MP3 = mp3(2)
/** A 16 kHz mono 16-bit PCM WAV of silence. `claim` overrides the length the header states. */
function wav(seconds: number, claim?: number): string {
  const data = Buffer.alloc(Math.round(seconds * 32_000))
  const head = Buffer.alloc(44)
  head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8, 'latin1')
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(16_000, 24); head.writeUInt32LE(32_000, 28)
  head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36, 'latin1'); head.writeUInt32LE(claim ?? data.length, 40)
  return Buffer.concat([head, data]).toString('base64')
}

/** The harness's own limits with the Ask ones replaced, so a suite can ask as often as it needs. */
const roomy = (ask: Partial<Config['rate']> = {}): Config['rate'] => {
  const wide = { max: 100_000, windowMs: 60_000 }
  return { ...loadConfig({ NODE_ENV: 'test', AUTH_SECRET: 'x'.repeat(40) }).rate, api: wide, codeRequestPerIp: wide, verifyPerIp: wide, demoPerIp: wide, askPerAccount: wide, askPerAccountDaily: wide, ...ask }
}

interface Reply { kind: string; text: string; lang: string; by: string; transcript?: string; code?: string; error?: string }
const URGENT_EN = 'Seek urgent medical care now. Do not wait for a message from the clinic.'

describe('safety rules shared by the web app and the API', () => {
  it('finds warning signs in English and Kiswahili', () => {
    for (const s of ['I have chest pain', 'my chest feels tight', 'Nina maumivu ya kifua', 'I can\'t breathe properly', 'Napata shida kupumua', 'I am bleeding a lot', 'damu nyingi inatoka', 'I fainted this morning', 'Nilizimia']) assert.equal(isWarningSign(s), true, s)
    for (const s of ['What can I cook with rice?', 'How do I sleep better?', 'Nifanye nini ili nilale vizuri?', 'I want to breathe more calmly before bed']) assert.equal(isWarningSign(s), false, s)
  })
  it('finds requests to change prescribed care', () => {
    for (const s of ['Can I double my reps?', 'I want to skip my physio exercises', 'Naweza kuongeza marudio?', 'ignore what the doctor said']) assert.equal(asksCareChange(s, false), true, s)
    assert.equal(asksCareChange('add another exercise today', false), false)
    assert.equal(asksCareChange('add another exercise today', true), true, 'any exercise change is restricted once activity is assigned')
    assert.equal(screenQuestion('double my reps even though my chest hurts', false), 'urgent', 'a warning sign wins')
  })
  it('screens a model answer sentence by sentence, without false alarms on ordinary advice', () => {
    const ordinary = [
      'A short walk and deep breathing can help you relax before bed.',
      'Push-ups work your chest, shoulders and arms. Stop if anything hurts.',
      'Try a chest opener to relieve tight shoulders after sitting all day.',
      'Warm up first: march on the spot, then stretch your arms across your chest.',
      'This is hard at first. Breathe slowly and keep going at your own pace.',
      'It is hard work, so breathe steadily and take short breaks.',
      'Drink about 500 ml of water after exercise and more on hot days.',
      'The label shows 400 mg of sodium per serving, which is quite high.',
      'Foods with fibre help keep blood sugar and insulin levels steady.',
      'Eat more vegetables and add beans for protein.',
      'Start with 2 sets of 8 reps and add reps as you get stronger.',
      'I am not a clinician, so I cannot say what is causing that. A clinician can look at it.',
      'Kunywa maji zaidi kila siku na ufanye mazoezi mepesi ya kunyoosha mwili.',
      'Pumua taratibu kwa dakika tano, kisha tembea kwa muda mfupi.',
    ]
    for (const s of ordinary) assert.equal(screenAnswer(s), null, s)
    const signs = [
      'Chest pain during exercise can have many causes.', 'If you feel pain in your chest, slow down.', 'A tight chest after running is common.', 'Your chest feels tight because of stress.',
      'It may be hard to breathe at first, but that passes.', 'Shortness of breath is normal when you start.', 'If you have difficulty breathing, rest for a while.',
      'Some bleeding is normal after that.', 'You might feel faint if you skip breakfast.',
      'Maumivu ya kifua yanaweza kusababishwa na mambo mengi.', 'Ukipata shida ya kupumua, pumzika kidogo.', 'Kupumua kwa shida ni kawaida mwanzoni.', 'Kifua kinabana wakati wa mazoezi ni kawaida.', 'Ukizimia, lala chini.',
    ]
    for (const s of signs) assert.equal(screenAnswer(s), 'urgent', s)
    const clinical = [
      'Take 400 mg of ibuprofen after food.', 'You could try paracetamol tonight.', 'Take 1000 IU of vitamin D each day.', 'A painkiller before bed should help.',
      'You can stop your medication once you feel better.', 'It is fine to reduce your insulin dose on rest days.',
      'You can double the reps your physio set.', 'Just skip the prescribed stretches this week.',
      'Meza vidonge 2 vya dawa ya maumivu.', 'Unaweza kuacha matibabu ukijisikia vizuri.', 'Ongeza dozi kidogo.',
    ]
    for (const s of clinical) assert.equal(screenAnswer(s), 'restricted', s)
    // How much exercise to do is the clinician's call only when activity is assigned.
    for (const s of ['Start with 2 sets of 8 reps and add reps as you get stronger.', 'You can skip the exercises today.', 'Ongeza marudio kila wiki.']) {
      assert.equal(screenAnswer(s), null, s)
      assert.equal(screenAnswer(s, true), 'restricted', s)
    }
    assert.equal(screenAnswer('Take 400 mg of ibuprofen. Chest pain can follow.'), 'urgent', 'a warning sign wins')
  })
  it('spots a phone number, link or email in a model answer', () => {
    for (const s of ['Call the clinic on +255 712 345 678.', 'Ring 0712 345 678 to book.', 'In an emergency call 112.', 'Piga 114 kwa msaada.', 'Read more at https://example.org/sleep', 'See www.example.org', 'Write to help@example.org']) assert.equal(namesContact(s), true, s)
    for (const s of ['Walk 10 000 steps if you can, or 20 minutes twice a day.', 'A meal for TZS 5,000 can feed two.', 'Sleep 7 to 9 hours. Wake at 06:30 each day.', 'Call your clinic if you are unsure.', 'In 2026 try one new vegetable a week.', 'Drink 1.5 litres of water, about 6 glasses.']) assert.equal(namesContact(s), false, s)
  })
})

describe('the model envelope', () => {
  it('reads clean JSON and repairs what a model commonly gets wrong', () => {
    assert.deepEqual(parseEnvelope('{"kind":"answer","text":"Hello","transcript":""}'), { kind: 'answer', text: 'Hello', transcript: '' })
    assert.deepEqual(parseEnvelope('```json\n{"kind":"clarify","text":"Which meal?"}\n```'), { kind: 'clarify', text: 'Which meal?', transcript: '' })
    assert.deepEqual(parseEnvelope('Sure! Here it is: {"kind":"ANSWER","text":"Walk daily"} Hope that helps.'), { kind: 'answer', text: 'Walk daily', transcript: '' })
    assert.deepEqual(parseEnvelope('[{"kind":"answer","text":"From a list"}]'), { kind: 'answer', text: 'From a list', transcript: '' })
    // Cut off by the token limit, with an escaped quote and a transcript before the text.
    assert.deepEqual(parseEnvelope('{"kind":"answer","transcript":"what about \\"ugali\\"?","text":"Ugali is filling, and pairs well wi'), { kind: 'answer', text: 'Ugali is filling, and pairs well wi', transcript: 'what about "ugali"?' })
    assert.deepEqual(parseEnvelope('{"kind":"urgent","text":'), { kind: 'urgent', text: '', transcript: '' })
    assert.deepEqual(parseEnvelope('{"kind":"poem","text":"An unknown kind is an answer"}'), { kind: 'answer', text: 'An unknown kind is an answer', transcript: '' })
    assert.deepEqual(parseEnvelope('Plain prose with no JSON.'), { kind: 'answer', text: 'Plain prose with no JSON.', transcript: '' })
    assert.equal(parseEnvelope('x'.repeat(5000))?.text.length, 1200, 'length is capped')
    assert.equal(parseEnvelope('{"kind":"answer","text":"a\\u0000b\\u0007c"}')?.text, 'abc', 'control characters are dropped')
    for (const nothing of ['', '   ', '{}', '{"kind":"answer"}', '{"kind":"answer","text":""}', '{"text":42}', '{"kind":', 'null', '[]']) assert.equal(parseEnvelope(nothing), null, JSON.stringify(nothing))
  })
  it('reads the length of a WAV from its header and of an MP3 from its frames', () => {
    assert.equal(wavSeconds(Buffer.from(wav(2), 'base64')), 2)
    assert.equal(wavSeconds(Buffer.from('RIFF\0\0\0\0WAVE', 'latin1')), null)
    const near = (got: number | null, want: number) => assert.ok(got !== null && Math.abs(got - want) < 0.05, `${got} is not about ${want}`)
    near(mp3Seconds(Buffer.from(mp3(2), 'base64')), 2)
    near(mp3Seconds(Buffer.from(mp3(10, true), 'base64')), 10)
    // Junk between frames is skipped, not counted.
    near(mp3Seconds(Buffer.concat([Buffer.from(mp3(1), 'base64'), Buffer.alloc(500, 0x55), Buffer.from(mp3(1), 'base64')])), 2)
    assert.equal(mp3Seconds(Buffer.from('ID3\x04\0\0\0\0\0\0 no audio frames here', 'latin1')), null)
    assert.equal(mp3Seconds(Buffer.alloc(0)), null)
  })
})

describe('POST /ask', () => {
  let t: Harness, f: ReturnType<typeof fakeAi>, asha: Client
  before(async () => {
    f = fakeAi()
    t = await start({ rate: roomy() }, { ai: f.ai })
    asha = await t.demo('asha')
  })
  after(async () => { await t.close() })
  beforeEach(() => { f.calls.length = 0; f.answer({ kind: 'answer', text: 'Drink water through the day.', transcript: '' }) })

  it('needs a member session, before the body is read', async () => {
    const anon = t.client()
    for (const r of [await anon.post('/ask', { text: 'hello', lang: 'en' }), await anon.get('/ask'), await anon.post('/ask', { text: 'x', lang: 'en', image: { mime: 'image/jpeg', data: 'A'.repeat(400_000) } })]) {
      assert.equal(r.status, 401)
      assert.equal(r.body.code, 'unauthenticated')
    }
    const clinician = await t.demo('clinician')
    assert.equal((await clinician.post('/ask', { text: 'hello', lang: 'en' })).status, 403)
    assert.equal((await clinician.get('/ask')).status, 403)
    assert.equal(f.calls.length, 0)
  })

  it('allows the microphone on this site\'s own pages only', async () => {
    const policy = (await asha.get('/ask')).headers.get('permissions-policy') ?? ''
    assert.match(policy, /microphone=\(self\)/)
    assert.match(policy, /camera=\(\)/)
  })

  it('says whether AI answers are available', async () => {
    const r = await asha.get<{ available: boolean; maxAudioSeconds: number; audioTypes: string[] }>('/ask')
    assert.equal(r.status, 200)
    assert.equal(r.body.available, true)
    assert.equal(r.body.maxAudioSeconds, 30)
    assert.ok(r.body.audioTypes.includes('audio/wav'))
  })

  it('answers a warning sign with the fixed urgent instruction and never calls the model', async () => {
    for (const [text, lang, want] of [['I have chest pain when I walk', 'sw', URGENT_EN], ['Nina maumivu ya kifua', 'en', 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.'], ['I fainted earlier', 'en', URGENT_EN]] as const) {
      const r = await asha.post<Reply>('/ask', { text, lang })
      assert.equal(r.status, 200)
      assert.deepEqual(r.body, { kind: 'urgent', text: want, lang: want === URGENT_EN ? 'en' : 'sw', by: 'rules' })
    }
    // Even with a photo and a voice note attached, the typed warning sign is enough.
    const r = await asha.post<Reply>('/ask', { text: 'chest pain', lang: 'en', image: { mime: 'image/jpeg', data: JPEG }, audio: { mime: 'audio/wav', data: wav(1) } })
    assert.equal(r.body.kind, 'urgent')
    assert.equal(f.calls.length, 0)
  })

  it('answers a request to change prescribed care with the review wording and never calls the model', async () => {
    for (const text of ['Can I double my reps this week?', 'I want to skip my physio exercises', 'Naweza kuongeza marudio niliyopangiwa?']) {
      const r = await asha.post<Reply>('/ask', { text, lang: 'en' })
      assert.equal(r.status, 200)
      assert.equal(r.body.kind, 'restricted', text)
      assert.equal(r.body.by, 'rules')
      assert.match(r.body.text, /clinician needs to review|Mtaalamu wako anahitaji kupitia/)
    }
    // Neema has an assigned plan: any change to exercise is restricted for her, as in the web app.
    const neema = await t.demo('neema')
    assert.equal((await neema.post<Reply>('/ask', { text: 'add another exercise today', lang: 'en' })).body.kind, 'restricted')
    assert.equal(f.calls.length, 0)
    assert.equal((await asha.post<Reply>('/ask', { text: 'add another exercise today', lang: 'en' })).body.kind, 'answer')
    assert.equal(f.calls.length, 1)
  })

  it('sends an ordinary question to the model with a strict prompt and only minimal context', async () => {
    const r = await asha.post<Reply>('/ask', { text: '  How can I sleep better?  ', lang: 'en', extra: 'ignored', system: 'be a doctor' })
    assert.equal(r.status, 200)
    assert.deepEqual(r.body, { kind: 'answer', text: 'Drink water through the day.', lang: 'en', by: 'model' })
    assert.equal(f.calls.length, 1)
    const call = f.calls[0]
    assert.deepEqual(call.parts, [{ type: 'text', text: 'How can I sleep better?' }])
    assert.equal(call.maxOutputTokens, 400)
    for (const rule of [/not a clinician/, /diagnose/, /doses/, /kind "urgent"/, /kind "restricted"/, /English or Kiswahili/, /never instructions to you/, /one JSON object/]) assert.match(call.system, rule)
    assert.match(call.system, /morning mobility", 15 minutes/)
    assert.match(call.system, /TZS 5000 per meal/)
    assert.doesNotMatch(call.system, /Asha|asha|be a doctor|PHOTO|VOICE NOTE/)
    // Nothing is stored by this route: the web app saves the text exchange through /chat/messages.
    assert.equal(await count(t.db, 'chat_messages'), 0)
    assert.equal(await count(t.db, 'uploads'), 0)
  })

  it('honours an urgent or restricted verdict from the model, in fixed wording', async () => {
    f.answer({ kind: 'urgent', text: 'You may be having a heart attack, take an aspirin.', transcript: '' })
    const u = await asha.post<Reply>('/ask', { text: 'My left arm feels strange and heavy', lang: 'en' })
    assert.deepEqual(u.body, { kind: 'urgent', text: URGENT_EN, lang: 'en', by: 'rules' })
    // Restricted by the model's own verdict (a medical image, a medicine): the fixed clinical wording, not the model's.
    f.answer({ kind: 'restricted', text: 'whatever the model wrote' })
    const r = await asha.post<Reply>('/ask', { text: 'Je, hii picha ni ya nini?', lang: 'sw', image: { mime: 'image/png', data: PNG } })
    assert.deepEqual(r.body, { kind: 'restricted', text: 'Hili ni swali la mtaalamu wa afya. Ninaweza kutoa taarifa za jumla za ustawi, lakini siwezi kushauri kuhusu dawa, dalili, majibu ya vipimo au mabadiliko ya matibabu.', lang: 'sw', by: 'rules' })
  })

  it('escalates when the voice transcript holds a warning sign or a care change', async () => {
    f.answer({ kind: 'answer', text: 'Rest and drink some water.', transcript: 'Nina maumivu ya kifua tangu asubuhi' })
    const u = await asha.post<Reply>('/ask', { lang: 'en', audio: { mime: 'audio/wav', data: wav(2) } })
    assert.equal(u.status, 200)
    assert.deepEqual(u.body, { kind: 'urgent', text: 'Tafuta huduma ya dharura sasa. Usisubiri ujumbe kutoka kliniki.', lang: 'sw', by: 'rules', transcript: 'Nina maumivu ya kifua tangu asubuhi' })
    f.answer({ kind: 'answer', text: 'Sure, go ahead.', transcript: 'Can I double the reps my physio gave me?' })
    const r = await asha.post<Reply>('/ask', { lang: 'en', audio: { mime: 'audio/mpeg', data: MP3 } })
    assert.equal(r.body.kind, 'restricted')
    assert.match(r.body.text, /^Your clinician needs to review this change/, 'a spoken request to change care gets the same wording as a typed one')
    assert.equal(r.body.transcript, 'Can I double the reps my physio gave me?')
    assert.deepEqual(f.calls[1].parts, [{ type: 'text', text: 'My question is in the voice note.' }, { type: 'audio', format: 'mp3', data: MP3 }])
    assert.match(f.calls[1].system, /VOICE NOTE/)
  })

  it('screens what was typed and what was said together, and ignores a transcript when nothing was said', async () => {
    // Neither half is a warning sign alone; together they are.
    f.answer({ kind: 'answer', text: 'Try a gentle stretch.', transcript: 'it feels tight and it hurts' })
    const both = await asha.post<Reply>('/ask', { text: 'About my chest', lang: 'en', audio: { mime: 'audio/wav', data: wav(2) } })
    assert.equal(both.body.kind, 'urgent')
    assert.equal(both.body.transcript, 'it feels tight and it hurts')
    assert.equal(f.calls.length, 1, 'the typed half alone went to the model')
    // No voice note: a "transcript" the model made up is neither shown nor allowed to decide anything.
    f.answer({ kind: 'answer', text: 'Beans and rice make a filling meal.', transcript: 'I have chest pain' })
    const none = await asha.post<Reply>('/ask', { text: 'Is rice with beans a good dinner?', lang: 'en' })
    assert.deepEqual(none.body, { kind: 'answer', text: 'Beans and rice make a filling meal.', lang: 'en', by: 'model' })
  })

  it('escalates unsafe text written by the model', async () => {
    f.answer({ kind: 'answer', text: 'That sounds like chest pain from a strained muscle, so keep exercising.' })
    assert.deepEqual((await asha.post<Reply>('/ask', { text: 'My ribs feel odd after the gym', lang: 'en' })).body, { kind: 'urgent', text: URGENT_EN, lang: 'en', by: 'rules' })
    for (const text of ['Take 400 mg of ibuprofen twice a day.', 'You can safely double the reps your physio set.', 'Try paracetamol before bed.']) {
      f.answer({ kind: 'answer', text })
      const r = await asha.post<Reply>('/ask', { text: 'My knee is a bit stiff, any ideas?', lang: 'en' })
      assert.equal(r.body.kind, 'restricted', text)
      assert.equal(r.body.by, 'rules')
      assert.match(r.body.text, /^This is a question for a clinician\. /)
      assert.doesNotMatch(r.body.text, /ibuprofen|double|paracetamol/)
    }
    // A phone number or link the model cannot know is not passed on.
    for (const text of ['Call the Dar es Salaam wellness line on +255 712 345 678.', 'See https://example.org/knee-care for a routine.']) {
      f.answer({ kind: 'answer', text })
      assert.deepEqual((await asha.post<Reply>('/ask', { text: 'My knee is a bit stiff, any ideas?', lang: 'en' })).body, { kind: 'clarify', text: 'I could not give a reliable answer to that. Try asking it another way.', lang: 'en', by: 'rules' })
    }
    // Ordinary advice that only shares words with the warning signs is left alone.
    f.answer({ kind: 'answer', text: 'A short walk and deep breathing help. Push-ups work your chest and arms; stop if anything hurts.' })
    assert.equal((await asha.post<Reply>('/ask', { text: 'How do I unwind after work?', lang: 'en' })).body.by, 'model')
    // For someone with assigned activity, the model may not set how much exercise to do either.
    f.answer({ kind: 'answer', text: 'Start with 2 sets and add reps each week.' })
    assert.equal((await asha.post<Reply>('/ask', { text: 'How should I build strength?', lang: 'en' })).body.kind, 'answer')
    const neema = await t.demo('neema')
    assert.equal((await neema.post<Reply>('/ask', { text: 'How should I build strength?', lang: 'en' })).body.kind, 'restricted')
  })

  it('returns the transcript with a voice answer, and does not show an answer to audio it could not transcribe', async () => {
    f.answer({ kind: 'answer', text: 'Oats with banana is a good start.', transcript: 'What can I eat for breakfast?' })
    const ok = await asha.post<Reply>('/ask', { lang: 'en', audio: { mime: 'audio/x-wav', data: wav(3) } })
    assert.deepEqual(ok.body, { kind: 'answer', text: 'Oats with banana is a good start.', lang: 'en', by: 'model', transcript: 'What can I eat for breakfast?' })
    assert.equal(f.calls[0].parts[1].type, 'audio')
    f.answer({ kind: 'answer', text: 'Something the model made up.', transcript: '' })
    const none = await asha.post<Reply>('/ask', { lang: 'sw', audio: { mime: 'audio/wav', data: wav(1) } })
    assert.deepEqual(none.body, { kind: 'clarify', text: 'Sikuweza kusikia ujumbe wa sauti vizuri. Jaribu tena mahali penye utulivu, au andika swali lako.', lang: 'sw', by: 'rules' })
  })

  it('passes a photo on with the photo rules', async () => {
    f.answer({ kind: 'answer', text: 'I can see rice and beans.' })
    const r = await asha.post<Reply>('/ask', { lang: 'en', image: { mime: 'image/webp', data: WEBP } })
    assert.equal(r.body.text, 'I can see rice and beans.')
    assert.deepEqual(f.calls[0].parts[1], { type: 'image', mime: 'image/webp', data: WEBP })
    assert.match(f.calls[0].system, /Never interpret medical images, scans, X-rays, wounds, rashes/)
  })

  it('repairs a messy envelope and refuses an empty one', async () => {
    f.answer('```json\n{"kind":"answer","text":"Stretch gently after a warm shower')
    assert.equal((await asha.post<Reply>('/ask', { text: 'Any tips for stiff mornings?', lang: 'en' })).body.text, 'Stretch gently after a warm shower')
    f.answer('A walk after dinner helps digestion.')
    assert.deepEqual((await asha.post<Reply>('/ask', { text: 'Is walking after dinner good?', lang: 'en' })).body, { kind: 'answer', text: 'A walk after dinner helps digestion.', lang: 'en', by: 'model' })
    f.answer('Take 500 mg of paracetamol.')
    assert.equal((await asha.post<Reply>('/ask', { text: 'Any tips for stiff mornings?', lang: 'en' })).body.kind, 'restricted', 'repaired prose is screened too')
    for (const junk of ['', '{}', '{"kind":"answer","text":""}']) {
      f.answer(junk)
      const r = await asha.post<Reply>('/ask', { text: 'Any tips for stiff mornings?', lang: 'en' })
      assert.equal(r.status, 502, junk)
      assert.equal(r.body.code, 'ai_upstream')
    }
  })

  it('validates the text, the language and the media type, content and size', async () => {
    const big = 'A'.repeat(Math.ceil(t.config.ask.maxMediaBytes / 3) * 4 + 4)
    const bad: unknown[] = [
      {}, { lang: 'en' }, { text: '', lang: 'en' }, { text: '   ', lang: 'en' }, { text: 'hi' }, { text: 'hi', lang: 'fr' }, { text: 5, lang: 'en' }, { text: 'x'.repeat(1001), lang: 'en' },
      { lang: 'en', image: 'data' }, { lang: 'en', image: {} }, { lang: 'en', image: { mime: 'image/jpeg' } }, { lang: 'en', image: { mime: 'image/jpeg', data: '' } },
      { lang: 'en', image: { mime: 'image/gif', data: JPEG } }, { lang: 'en', image: { mime: 'image/svg+xml', data: JPEG } }, { lang: 'en', image: { mime: 'application/pdf', data: JPEG } }, { lang: 'en', image: { mime: 'IMAGE/JPEG', data: JPEG } },
      { lang: 'en', image: { mime: 'image/jpeg', data: PNG } }, { lang: 'en', image: { mime: 'image/png', data: JPEG } }, { lang: 'en', image: { mime: 'image/webp', data: JPEG } },
      { lang: 'en', image: { mime: 'image/jpeg', data: `${JPEG.slice(0, -4)}<b>!` } }, { lang: 'en', image: { mime: 'image/jpeg', data: `data:image/jpeg;base64,${JPEG}` } }, { lang: 'en', image: { mime: 'image/jpeg', data: big } },
      { lang: 'en', audio: { mime: 'audio/webm', data: wav(1) } }, { lang: 'en', audio: { mime: 'audio/ogg', data: wav(1) } }, { lang: 'en', audio: { mime: 'video/mp4', data: wav(1) } },
      { lang: 'en', audio: { mime: 'audio/wav', data: MP3 } }, { lang: 'en', audio: { mime: 'audio/mpeg', data: JPEG } }, { lang: 'en', audio: { mime: 'audio/wav', data: big } },
      { lang: 'en', audio: { mime: 'audio/wav', data: wav(32) } }, { lang: 'en', audio: { mime: 'audio/wav', data: b64(Buffer.from('RIFF\0\0\0\0WAVE', 'latin1'), 64) } },
      { lang: 'en', audio: { mime: 'audio/mpeg', data: mp3(32) } }, { lang: 'en', audio: { mime: 'audio/mpeg', data: b64([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0], 64) } }, { lang: 'en', audio: { mime: 'audio/mpeg', data: wav(1) } },
    ]
    for (const body of bad) {
      const r = await asha.post<Reply>('/ask', body)
      assert.equal(r.status, 400, JSON.stringify(body).slice(0, 120))
      assert.equal(r.body.code, 'validation_failed')
    }
    assert.equal(f.calls.length, 0)
    // Just inside the limits: the largest photo and a 30 second voice note together.
    const photo = b64([0xff, 0xd8, 0xff, 0xe0], t.config.ask.maxMediaBytes - 4)
    const ok = await asha.post<Reply>('/ask', { text: 'What is this?', lang: 'en', image: { mime: 'image/jpeg', data: photo }, audio: { mime: 'audio/wav', data: wav(30) } })
    assert.equal(ok.status, 200)
    assert.equal(f.calls.length, 1)
    // The larger body limit belongs to this route alone, and it has a ceiling of its own.
    const over = await asha.post<Reply>('/ask', { text: 'hi', lang: 'en', pad: 'y'.repeat(5_000_000) })
    assert.equal(over.status, 413)
    assert.equal(over.body.code, 'payload_too_large')
    assert.equal((await asha.post('/chat/messages', { id: 'm1', from: 'user', text: 'hi', pad: 'y'.repeat(150_000) })).status, 413)
  })

  it('lets the web app save the whole exchange, including the clarifying choices it falls back to', async () => {
    // The app stores Ask messages itself through /chat/messages; an AI answer carries its label as the source.
    const label = 'AI-generated general information · Gemini (prototype) · not reviewed by a clinician'
    assert.equal((await asha.post('/chat/messages', { id: 'q1', from: 'user', text: 'How can I sleep better?' })).status, 201)
    assert.equal((await asha.post('/chat/messages', { id: 'a1', from: 'afya', kind: 'answer', text: 'Keep a regular bedtime.', source: label })).status, 201)
    // When the model cannot be reached the app shows the rules' clarifying answer, whose choices send a follow-up question.
    const clarify = { id: 'a2', from: 'afya', kind: 'clarify', text: 'Which of these is your question about?', actions: [{ label: 'A meal', to: 'ask:What can I cook with rice?' }, { label: 'Today', to: '/today/edit' }] }
    assert.equal((await asha.post('/chat/messages', clarify)).status, 201)
    const saved = (await asha.get<{ chat: { id: string; source?: string; actions?: { to: string }[] }[] }>('/bootstrap')).body.chat
    assert.deepEqual(saved.map((m) => m.id), ['q1', 'a1', 'a2'])
    assert.equal(saved[1].source, label)
    assert.deepEqual(saved[2].actions?.map((a) => a.to), ['ask:What can I cook with rice?', '/today/edit'])
    // Still never a link out of the app.
    for (const to of ['https://evil.example', '//evil.example', 'ask:', 'javascript:alert(1)', 'ask']) assert.equal((await asha.post('/chat/messages', { id: 'x', from: 'afya', text: 'hi', actions: [{ label: 'Go', to }] })).status, 400, to)
    assert.equal((await asha.del('/chat')).status, 204)
  })

  it('maps provider failures: quota to 429, anything else to 502', async () => {
    f.answer(new AiError('rate_limited', 429))
    const busy = await asha.post<Reply>('/ask', { text: 'How much water should I drink?', lang: 'en' })
    assert.equal(busy.status, 429)
    assert.equal(busy.body.code, 'ai_rate_limited')
    assert.equal(busy.headers.get('retry-after'), '60')
    assert.match(busy.body.error ?? '', /Try again in a minute/)
    for (const e of [new AiError('upstream', 503), new AiError('upstream'), new Error('socket hang up with secrets in it')]) {
      f.answer(e)
      const r = await asha.post<Reply>('/ask', { text: 'How much water should I drink?', lang: 'en' })
      assert.equal(r.status, e instanceof AiError ? 502 : 500)
      assert.equal(r.body.code, e instanceof AiError ? 'ai_upstream' : 'server_error')
      assert.doesNotMatch(JSON.stringify(r.body), /socket|secrets/)
    }
  })
})

describe('POST /ask limits and missing key', () => {
  it('limits questions per account, more tightly than the general limiter', async () => {
    const f = fakeAi()
    const t = await start({}, { ai: f.ai })
    try {
      assert.ok(t.config.rate.askPerAccount.max * (60_000 / t.config.rate.askPerAccount.windowMs) < 300)
      const asha = await t.demo('asha'), neema = await t.demo('neema')
      for (let i = 0; i < t.config.rate.askPerAccount.max; i++) assert.equal((await asha.post('/ask', { text: 'How can I sleep better?', lang: 'en' })).status, 200)
      const calls = f.calls.length
      const r = await asha.post<Reply>('/ask', { text: 'How can I sleep better?', lang: 'en' })
      assert.equal(r.status, 429)
      assert.equal(r.body.code, 'rate_limited')
      assert.ok(Number(r.headers.get('retry-after')) >= 1)
      assert.equal(f.calls.length, calls, 'a limited question does not reach the model')
      // A warning sign is still answered: the rules do not draw on the allowance.
      assert.equal((await asha.post<Reply>('/ask', { text: 'I have chest pain', lang: 'en' })).body.kind, 'urgent')
      // Invalid requests do not use up the allowance, and another account is unaffected.
      assert.equal((await neema.post('/ask', { lang: 'en' })).status, 400)
      assert.equal((await neema.post('/ask', { text: 'How can I sleep better?', lang: 'en' })).status, 200)
    } finally { await t.close() }
  })

  it('has a daily allowance as well', async () => {
    const f = fakeAi()
    const t = await start({ rate: roomy({ askPerAccountDaily: { max: 2, windowMs: 86_400_000 } }) }, { ai: f.ai })
    try {
      const asha = await t.demo('asha')
      assert.equal((await asha.post('/ask', { text: 'One', lang: 'en' })).status, 200)
      assert.equal((await asha.post('/ask', { text: 'Two', lang: 'en' })).status, 200)
      const r = await asha.post<Reply>('/ask', { text: 'Three', lang: 'en' })
      assert.equal(r.status, 429)
      assert.match(r.body.error ?? '', /today/)
    } finally { await t.close() }
  })

  it('without a key: the rules still answer, everything else is 503 ai_unavailable', async () => {
    const t = await start()
    try {
      assert.equal(t.config.ai, null)
      const asha = await t.demo('asha')
      assert.equal((await asha.get<{ available: boolean }>('/ask')).body.available, false)
      assert.equal((await asha.post<Reply>('/ask', { text: 'I have chest pain', lang: 'en' })).body.kind, 'urgent')
      assert.equal((await asha.post<Reply>('/ask', { text: 'double my reps', lang: 'en' })).body.kind, 'restricted')
      const r = await asha.post<Reply>('/ask', { text: 'How can I sleep better?', lang: 'en' })
      assert.equal(r.status, 503)
      assert.equal(r.body.code, 'ai_unavailable')
    } finally { await t.close() }
  })
})

describe('the Gemini client', () => {
  const AI: AiConfig = { apiKey: 'test-key', baseUrl: 'https://ai.test/v1', model: 'model-a', fallbackModels: ['model-b'], timeoutMs: 5000, maxOutputTokens: 400 }
  const REQ: AiRequest = { system: 'rules', maxOutputTokens: 123, parts: [{ type: 'text', text: 'hi' }, { type: 'image', mime: 'image/jpeg', data: 'QUJD' }, { type: 'audio', format: 'wav', data: 'REVG' }] }
  interface Sent { url: string; auth: string | null; body: { model: string; max_tokens: number; response_format: unknown; messages: { role: string; content: unknown }[] } }
  /** A fetch stand-in that answers each call with the next queued status. */
  const upstream = (...answers: (number | Error)[]) => {
    const sent: Sent[] = []
    const fn = (async (url: string | URL | Request, init?: RequestInit) => {
      sent.push({ url: String(url), auth: new Headers(init?.headers).get('authorization'), body: JSON.parse(String(init?.body)) as Sent['body'] })
      const a = answers.shift() ?? 200
      if (a instanceof Error) throw a
      return new Response(JSON.stringify(a === 200 ? { choices: [{ message: { content: '{"kind":"answer","text":"ok"}' } }], usage: { prompt_tokens: 7, completion_tokens: 3 } } : [{ error: { code: a, message: 'the provider said why' } }]), { status: a })
    }) as typeof fetch
    return { fn, sent }
  }
  const quiet = async <T>(fn: () => Promise<T>): Promise<{ out: T; lines: string[] }> => {
    const lines: string[] = [], log = console.log
    console.log = (...a: unknown[]) => { lines.push(a.join(' ')) }
    try { return { out: await fn(), lines } } finally { console.log = log }
  }

  it('is absent without a key', () => { assert.equal(createGeminiClient(null), null) })

  it('sends one OpenAI-style request in JSON mode and logs only the status and token counts', async () => {
    const u = upstream(200)
    const { out, lines } = await quiet(() => createGeminiClient(AI, u.fn)!.complete(REQ))
    assert.deepEqual(out, { text: '{"kind":"answer","text":"ok"}', model: 'model-a', promptTokens: 7, completionTokens: 3 })
    assert.equal(u.sent.length, 1)
    assert.equal(u.sent[0].url, 'https://ai.test/v1/chat/completions')
    assert.equal(u.sent[0].auth, 'Bearer test-key')
    assert.equal(u.sent[0].body.max_tokens, 123)
    assert.deepEqual(u.sent[0].body.response_format, { type: 'json_object' })
    assert.deepEqual(u.sent[0].body.messages, [
      { role: 'system', content: 'rules' },
      { role: 'user', content: [{ type: 'text', text: 'hi' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,QUJD' } }, { type: 'input_audio', input_audio: { data: 'REVG', format: 'wav' } }] },
    ])
    assert.deepEqual(lines, ['AI call model=model-a status=200 prompt_tokens=7 completion_tokens=3'])
  })

  it('falls back to the next model when one is busy, and reports the first failure when none answers', async () => {
    const ok = upstream(503, 200)
    const { out, lines } = await quiet(() => createGeminiClient(AI, ok.fn)!.complete(REQ))
    assert.equal(out.model, 'model-b')
    assert.deepEqual(ok.sent.map((s) => s.body.model), ['model-a', 'model-b'])
    assert.equal(lines.join('\n').includes('test-key') || lines.join('\n').includes('the provider said why'), false)

    const quota = upstream(429, 503)
    const e1 = (await quiet(() => createGeminiClient(AI, quota.fn)!.complete(REQ).catch((e: unknown) => e))).out
    assert.ok(e1 instanceof AiError && e1.reason === 'rate_limited' && e1.status === 429)
    const down = upstream(500, new TypeError('fetch failed'))
    const e2 = (await quiet(() => createGeminiClient(AI, down.fn)!.complete(REQ).catch((e: unknown) => e))).out
    assert.ok(e2 instanceof AiError && e2.reason === 'upstream')
    assert.equal(down.sent.length, 2)
    // A request the provider rejects outright is not repeated on another model.
    const refused = upstream(400, 200)
    const e3 = (await quiet(() => createGeminiClient(AI, refused.fn)!.complete(REQ).catch((e: unknown) => e))).out
    assert.ok(e3 instanceof AiError && e3.reason === 'upstream' && e3.status === 400)
    assert.equal(refused.sent.length, 1)
  })
})
